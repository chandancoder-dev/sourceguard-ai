import crypto from "node:crypto";
import mongoose from "mongoose";
import { AuditLog, CachedResponse } from "../models/index.js";
import { AppError } from "../utils/errors.js";
import {
  evaluateSourceAccess,
  normalizeAudience,
  normalizePurpose,
} from "./permissionService.js";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;
const DEFAULT_TTL_SECONDS = 3600;

const assertValidObjectId = (id, label = "cache id") => {
  if (!id || !OBJECT_ID_REGEX.test(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(
      `Invalid ${label}. Expected a 24-character hexadecimal ObjectId.`,
      400,
      "INVALID_ID",
    );
  }
};

export const normalizeQueryText = (query = "") =>
  String(query)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[?!.,;:]+$/g, "");

export const generateCacheKey = ({
  query,
  audience,
  requestingRole,
  purpose,
  sourceIds = [],
}) => {
  const normalizedQuery = normalizeQueryText(query);
  const normalizedAudience = normalizeAudience(audience);
  const normalizedPurpose = normalizePurpose(purpose, normalizedAudience);
  const normalizedRole = String(requestingRole || "default")
    .trim()
    .toLowerCase();
  const sortedSourceIds = Array.from(
    new Set((sourceIds || []).map((id) => String(id).trim()).filter(Boolean)),
  ).sort();

  const payload = JSON.stringify({
    q: normalizedQuery,
    a: normalizedAudience,
    r: normalizedRole,
    p: normalizedPurpose,
    s: sortedSourceIds,
  });

  return crypto.createHash("sha256").update(payload).digest("hex");
};

const writeCacheAudit = async ({
  eventType,
  actor = "system",
  sourceIds = [],
  audience = "system",
  purpose = null,
  cacheId = null,
  accessDecision = null,
  decisionReason = null,
  action,
  metadata = {},
  session = null,
}) => {
  const doc = {
    eventType,
    actor,
    sourceId: sourceIds.length === 1 ? sourceIds[0] : null,
    sourceIds,
    audience,
    purpose,
    cacheId,
    accessDecision,
    decisionReason,
    action,
    timestamp: new Date(),
    metadata,
  };

  if (session) {
    await AuditLog.create([doc], { session });
  } else {
    await AuditLog.create(doc);
  }
};

export const findCacheEntry = async ({ cacheKey }) => {
  if (!cacheKey) return null;
  return CachedResponse.findOne({ cacheKey }).lean();
};

export const saveCacheEntry = async ({
  cacheKey,
  query,
  normalizedQuery,
  response,
  audience,
  requestingRole,
  purpose,
  sourceIds = [],
  sourceLineage = [],
  consentSnapshot = {},
  sourceReferences = [],
  facts = [],
  ttlSeconds = DEFAULT_TTL_SECONDS,
  actor = "system",
}) => {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlSeconds * 1000);
  const cleanNormalized = normalizedQuery || normalizeQueryText(query);
  const cleanAudience = normalizeAudience(audience);
  const cleanPurpose = normalizePurpose(purpose, cleanAudience);
  const cleanRole = String(requestingRole || "default")
    .trim()
    .toLowerCase();

  const uniqueSourceIds = Array.from(
    new Set(sourceIds.map((id) => id.toString())),
  ).map((id) => new mongoose.Types.ObjectId(id));

  const entry = await CachedResponse.findOneAndUpdate(
    { cacheKey },
    {
      $set: {
        query,
        normalizedQuery: cleanNormalized,
        response,
        audience: cleanAudience,
        requestingRole: cleanRole,
        purpose: cleanPurpose,
        sourceIds: uniqueSourceIds,
        sourceLineage,
        consentSnapshot,
        sourceReferences,
        facts,
        status: "active",
        generatedAt: now,
        expiresAt,
        invalidatedAt: null,
        invalidationReason: null,
        invalidatedBy: null,
      },
    },
    { upsert: true, returnDocument: "after", runValidators: true },
  );

  await writeCacheAudit({
    eventType: "CACHE_CREATED",
    actor,
    sourceIds: uniqueSourceIds,
    audience: cleanAudience,
    purpose: cleanPurpose,
    cacheId: entry._id,
    accessDecision: "CREATED",
    decisionReason: "Authorized response stored in MongoDB cache.",
    action: `Cached ${cleanAudience} response (${cleanPurpose}) for ${uniqueSourceIds.length} source(s)`,
    metadata: {
      consentVersions: consentSnapshot,
      expiresAt,
    },
  });

  return entry.toObject();
};

const markEntryUnavailable = async ({
  entryId,
  status = "invalidated",
  reason,
  invalidatedBy = "system",
  sourceIds = [],
  audience = "system",
  purpose = null,
  consentVersions = {},
  eventType = "CACHE_INVALIDATED",
  session = null,
}) => {
  const now = new Date();
  const query = CachedResponse.findByIdAndUpdate(
    entryId,
    {
      $set: {
        status,
        response: null,
        facts: [],
        invalidatedAt: now,
        invalidationReason: reason,
        invalidatedBy,
      },
    },
    { returnDocument: "after", session },
  );

  await query;

  await writeCacheAudit({
    eventType,
    actor: invalidatedBy,
    sourceIds,
    audience,
    purpose,
    cacheId: entryId,
    accessDecision: status === "expired" ? "EXPIRED" : "INVALIDATED",
    decisionReason: reason,
    action: `Cache entry ${status}: ${reason}`,
    metadata: { consentVersions },
    session,
  });
};

export const validateCacheEntry = async ({
  entry,
  audience,
  requestingRole,
  purpose,
  actor = "system",
}) => {
  if (!entry) {
    return { valid: false, reason: "Cache miss: no entry found." };
  }

  const normalizedAudience = normalizeAudience(audience);
  const normalizedPurpose = normalizePurpose(purpose, normalizedAudience);
  const normalizedRole = String(requestingRole || "default")
    .trim()
    .toLowerCase();

  // Check explicit status first.
  if (entry.status !== "active" || entry.response === null) {
    return {
      valid: false,
      reason: `Cache entry is ${entry.status} and cannot be served.`,
    };
  }

  // Check expiration timestamp (even before MongoDB TTL background sweep runs).
  if (entry.expiresAt && new Date(entry.expiresAt).getTime() <= Date.now()) {
    await markEntryUnavailable({
      entryId: entry._id,
      status: "expired",
      reason: "Cache entry TTL expired.",
      invalidatedBy: actor,
      sourceIds: entry.sourceIds || [],
      audience: entry.audience,
      purpose: entry.purpose,
      consentVersions: entry.consentSnapshot || {},
      eventType: "CACHE_EXPIRED",
    });

    return {
      valid: false,
      reason: "Cache entry has expired.",
    };
  }

  // Enforce strict audience / role / purpose segregation.
  if (
    entry.audience !== normalizedAudience ||
    entry.requestingRole !== normalizedRole ||
    entry.purpose !== normalizedPurpose
  ) {
    await writeCacheAudit({
      eventType: "CACHE_REJECTED",
      actor,
      sourceIds: entry.sourceIds || [],
      audience: normalizedAudience,
      purpose: normalizedPurpose,
      cacheId: entry._id,
      accessDecision: "DENIED",
      decisionReason: "Cache audience, role, or purpose mismatch.",
      action: "Rejected cache hit due to audience/role/purpose mismatch",
      metadata: {
        cachedAudience: entry.audience,
        requestedAudience: normalizedAudience,
        cachedPurpose: entry.purpose,
        requestedPurpose: normalizedPurpose,
      },
    });

    return {
      valid: false,
      reason: "Cache entry does not match requesting audience, role, or purpose.",
    };
  }

  // Collect all root source IDs from both sourceIds and sourceLineage.
  const rootIdSet = new Set();
  for (const id of entry.sourceIds || []) {
    rootIdSet.add(id.toString());
  }
  for (const item of entry.sourceLineage || []) {
    if (item?.sourceId) {
      rootIdSet.add(item.sourceId.toString());
    }
  }
  const rootSourceIds = Array.from(rootIdSet);

  // Fail closed when provenance is missing.
  if (rootSourceIds.length === 0) {
    const reason =
      "Cache entry has missing source provenance (fail-closed rejection).";
    await markEntryUnavailable({
      entryId: entry._id,
      status: "invalidated",
      reason,
      invalidatedBy: actor,
      sourceIds: [],
      audience: normalizedAudience,
      purpose: normalizedPurpose,
      eventType: "CACHE_REJECTED",
    });

    return { valid: false, reason };
  }

  const storedSnapshot = entry.consentSnapshot || {};
  const currentConsentVersions = {};

  for (const sourceId of rootSourceIds) {
    let evaluation;
    try {
      evaluation = await evaluateSourceAccess({
        sourceId,
        audience: normalizedAudience,
        role: normalizedRole,
        purpose: normalizedPurpose,
        actor,
        recordAudit: false,
      });
    } catch (error) {
      const reason = `Failed to verify provenance source ${sourceId} (fail-closed): ${error.message}`;
      await markEntryUnavailable({
        entryId: entry._id,
        status: "invalidated",
        reason,
        invalidatedBy: actor,
        sourceIds: rootSourceIds,
        audience: normalizedAudience,
        purpose: normalizedPurpose,
        consentVersions: storedSnapshot,
        eventType: "CACHE_REJECTED",
      });
      return { valid: false, reason };
    }

    currentConsentVersions[sourceId] = evaluation.consentVersion;

    if (!evaluation.allowed) {
      const reason = `Contributing source ${evaluation.sourceTitle} is no longer permitted for ${normalizedAudience}: ${evaluation.reason}`;
      await markEntryUnavailable({
        entryId: entry._id,
        status: "invalidated",
        reason,
        invalidatedBy: actor,
        sourceIds: rootSourceIds,
        audience: normalizedAudience,
        purpose: normalizedPurpose,
        consentVersions: currentConsentVersions,
        eventType: "CACHE_REJECTED",
      });
      return { valid: false, reason };
    }

    const expectedVersion = storedSnapshot[sourceId] ?? null;
    if (expectedVersion !== evaluation.consentVersion) {
      const reason = `Consent version changed for ${evaluation.sourceTitle} (${expectedVersion} -> ${evaluation.consentVersion}).`;
      await markEntryUnavailable({
        entryId: entry._id,
        status: "invalidated",
        reason,
        invalidatedBy: actor,
        sourceIds: rootSourceIds,
        audience: normalizedAudience,
        purpose: normalizedPurpose,
        consentVersions: currentConsentVersions,
        eventType: "CACHE_REJECTED",
      });
      return { valid: false, reason };
    }
  }

  await writeCacheAudit({
    eventType: "CACHE_HIT",
    actor,
    sourceIds: rootSourceIds,
    audience: normalizedAudience,
    purpose: normalizedPurpose,
    cacheId: entry._id,
    accessDecision: "ALLOWED",
    decisionReason: "All source permissions and consent versions verified current.",
    action: `Validated cache hit for ${normalizedAudience} (${normalizedPurpose})`,
    metadata: { consentVersions: currentConsentVersions },
  });

  return {
    valid: true,
    entry,
    consentVersions: currentConsentVersions,
  };
};

export const invalidateAffectedCacheEntries = async ({
  sourceIds = [],
  audiences = null,
  purposes = null,
  includeTranslationPurpose = false,
  reason = "Source permissions changed.",
  invalidatedBy = "system",
  session = null,
}) => {
  const objectIds = Array.from(new Set(sourceIds.map((id) => id.toString())))
    .filter((id) => OBJECT_ID_REGEX.test(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (objectIds.length === 0) {
    return { invalidatedCount: 0, invalidatedIds: [] };
  }

  const filter = {
    status: "active",
    $or: [
      { sourceIds: { $in: objectIds } },
      { "sourceLineage.sourceId": { $in: objectIds } },
    ],
  };

  const scopeClauses = [];
  if (Array.isArray(audiences) && audiences.length > 0) {
    scopeClauses.push({ audience: { $in: audiences } });
  }
  if (Array.isArray(purposes) && purposes.length > 0) {
    scopeClauses.push({ purpose: { $in: purposes } });
  }
  if (includeTranslationPurpose) {
    scopeClauses.push({ purpose: "translate" });
  }

  if (scopeClauses.length > 0) {
    filter.$and = [{ $or: scopeClauses }];
  }

  const affected = await CachedResponse.find(filter)
    .select("_id sourceIds audience purpose consentSnapshot")
    .session(session || null)
    .lean();

  if (affected.length === 0) {
    return { invalidatedCount: 0, invalidatedIds: [] };
  }

  const now = new Date();
  const ids = affected.map((doc) => doc._id);

  await CachedResponse.updateMany(
    { _id: { $in: ids } },
    {
      $set: {
        status: "invalidated",
        response: null,
        facts: [],
        invalidatedAt: now,
        invalidationReason: reason,
        invalidatedBy,
      },
    },
    { session: session || undefined },
  );

  const auditDocs = affected.map((doc) => ({
    eventType: "CACHE_INVALIDATED",
    actor: invalidatedBy,
    sourceId: objectIds.length === 1 ? objectIds[0] : null,
    sourceIds: doc.sourceIds || [],
    audience: doc.audience,
    purpose: doc.purpose,
    cacheId: doc._id,
    accessDecision: "INVALIDATED",
    decisionReason: reason,
    action: `Invalidated ${doc.audience} cache entry (${doc.purpose}) due to permission change`,
    timestamp: now,
    metadata: {
      consentVersions: doc.consentSnapshot || {},
      triggerSourceIds: objectIds.map((id) => id.toString()),
    },
  }));

  await AuditLog.insertMany(auditDocs, { session: session || undefined });

  return {
    invalidatedCount: ids.length,
    invalidatedIds: ids.map((id) => id.toString()),
  };
};

export const expireOutdatedEntries = async (actor = "system") => {
  const now = new Date();
  const expiredDocs = await CachedResponse.find({
    status: "active",
    expiresAt: { $lte: now },
  })
    .select("_id sourceIds audience purpose consentSnapshot")
    .lean();

  if (expiredDocs.length === 0) {
    return { expiredCount: 0 };
  }

  const ids = expiredDocs.map((doc) => doc._id);
  await CachedResponse.updateMany(
    { _id: { $in: ids } },
    {
      $set: {
        status: "expired",
        response: null,
        facts: [],
        invalidatedAt: now,
        invalidationReason: "Cache entry TTL expired.",
        invalidatedBy: actor,
      },
    },
  );

  const auditDocs = expiredDocs.map((doc) => ({
    eventType: "CACHE_EXPIRED",
    actor,
    sourceIds: doc.sourceIds || [],
    audience: doc.audience,
    purpose: doc.purpose,
    cacheId: doc._id,
    accessDecision: "EXPIRED",
    decisionReason: "Cache entry TTL expired.",
    action: `Expired ${doc.audience} cache entry (${doc.purpose})`,
    timestamp: now,
    metadata: { consentVersions: doc.consentSnapshot || {} },
  }));

  await AuditLog.insertMany(auditDocs);

  return { expiredCount: ids.length };
};

export const getCacheStats = async () => {
  const [total, statusAgg, audienceAgg, purposeAgg] = await Promise.all([
    CachedResponse.countDocuments(),
    CachedResponse.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    CachedResponse.aggregate([
      { $group: { _id: "$audience", count: { $sum: 1 } } },
    ]),
    CachedResponse.aggregate([
      { $group: { _id: "$purpose", count: { $sum: 1 } } },
    ]),
  ]);

  const toMap = (agg) => {
    const out = {};
    for (const item of agg) out[item._id] = item.count;
    return out;
  };

  const byStatus = toMap(statusAgg);

  return {
    total,
    active: byStatus.active || 0,
    invalidated: byStatus.invalidated || 0,
    expired: byStatus.expired || 0,
    byAudience: toMap(audienceAgg),
    byPurpose: toMap(purposeAgg),
  };
};

export const getCacheEntryStatus = async (cacheId) => {
  assertValidObjectId(cacheId, "cache id");

  // Explicitly exclude response text from administrative status lookups.
  const entry = await CachedResponse.findById(cacheId)
    .select("-response -facts")
    .lean();

  if (!entry) {
    throw new AppError("Cache entry not found.", 404, "CACHE_NOT_FOUND");
  }

  return {
    id: entry._id.toString(),
    cacheKey: entry.cacheKey,
    audience: entry.audience,
    requestingRole: entry.requestingRole,
    purpose: entry.purpose,
    status: entry.status,
    sourceIds: (entry.sourceIds || []).map((id) => id.toString()),
    consentSnapshot: entry.consentSnapshot || {},
    generatedAt: entry.generatedAt,
    expiresAt: entry.expiresAt,
    invalidatedAt: entry.invalidatedAt,
    invalidationReason: entry.invalidationReason,
    invalidatedBy: entry.invalidatedBy,
  };
};
