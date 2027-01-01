import mongoose from "mongoose";
import { AuditLog, Consent, DerivedContent, Source } from "../models/index.js";
import { AppError } from "../utils/errors.js";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const AUDIENCES = Object.freeze({
  VISITOR: "VISITOR",
  STAFF_RESEARCHER: "STAFF_RESEARCHER",
  PUBLIC_EXHIBIT_EDITOR: "PUBLIC_EXHIBIT_EDITOR",
});

export const PURPOSES = Object.freeze({
  VIEW: "view",
  RESEARCH: "research",
  EXHIBIT: "exhibit",
  TRANSLATE: "translate",
  CHATBOT_RESPONSE: "chatbot_response",
});

const VALID_AUDIENCES = new Set(Object.values(AUDIENCES));
const VALID_PURPOSES = new Set(Object.values(PURPOSES));

const DEFAULT_PURPOSE_BY_AUDIENCE = {
  [AUDIENCES.VISITOR]: PURPOSES.VIEW,
  [AUDIENCES.STAFF_RESEARCHER]: PURPOSES.RESEARCH,
  [AUDIENCES.PUBLIC_EXHIBIT_EDITOR]: PURPOSES.EXHIBIT,
};

const DEFAULT_ROLE_BY_AUDIENCE = {
  [AUDIENCES.VISITOR]: "visitor",
  [AUDIENCES.STAFF_RESEARCHER]: "staff_researcher",
  [AUDIENCES.PUBLIC_EXHIBIT_EDITOR]: "exhibit_editor",
};

const assertValidObjectId = (id, label = "source id") => {
  if (!id || !OBJECT_ID_REGEX.test(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(
      `Invalid ${label}. Expected a 24-character hexadecimal ObjectId.`,
      400,
      "INVALID_SOURCE_ID",
    );
  }
};

export const normalizeAudience = (audience) => {
  if (typeof audience !== "string" || !VALID_AUDIENCES.has(audience.trim().toUpperCase())) {
    throw new AppError(
      `Invalid audience. Expected one of: ${Array.from(VALID_AUDIENCES).join(", ")}.`,
      400,
      "INVALID_AUDIENCE",
    );
  }
  return audience.trim().toUpperCase();
};

export const normalizePurpose = (purpose, audience) => {
  if (!purpose) {
    return DEFAULT_PURPOSE_BY_AUDIENCE[audience];
  }
  const normalized = String(purpose).trim().toLowerCase();
  if (!VALID_PURPOSES.has(normalized)) {
    throw new AppError(
      `Invalid purpose. Expected one of: ${Array.from(VALID_PURPOSES).join(", ")}.`,
      400,
      "INVALID_PURPOSE",
    );
  }
  return normalized;
};

const buildDecision = ({
  allowed,
  audience,
  role,
  purpose,
  source,
  reason,
  permissions,
  consentVersion,
  consentStatus,
}) => ({
  allowed,
  audience,
  role,
  purpose,
  sourceId: source._id.toString(),
  sourceSlug: source.slug,
  sourceTitle: source.title,
  owner: source.owner,
  consentRequired: source.accessPermissions.consentRequired,
  isIndependentPublicSource: source.isIndependentPublicSource,
  reason,
  permissions,
  consentVersion,
  consentStatus,
});

const evaluateWithConsent = ({ source, latestConsent, audience, role, purpose }) => {
  if (!latestConsent) {
    return buildDecision({
      allowed: false,
      audience,
      role,
      purpose,
      source,
      reason: "No consent record exists for this source.",
      permissions: {
        publicUse: false,
        staffResearchUse: false,
        publicTranslation: false,
      },
      consentVersion: null,
      consentStatus: "missing",
    });
  }

  const permissions = {
    publicUse: Boolean(latestConsent.publicUse),
    staffResearchUse: Boolean(latestConsent.staffResearchUse),
    publicTranslation: Boolean(latestConsent.publicTranslation),
  };

  const isWithdrawn =
    latestConsent.status === "partially_withdrawn" ||
    latestConsent.status === "withdrawn";

  // Output audience governs access — requesting role alone never overrides public restrictions.
  if (audience === AUDIENCES.STAFF_RESEARCHER) {
    if (purpose === PURPOSES.TRANSLATE) {
      const allowed = permissions.publicTranslation;
      return buildDecision({
        allowed,
        audience,
        role,
        purpose,
        source,
        reason: allowed
          ? "Public translation permission is active."
          : "Public translation permission has been withdrawn.",
        permissions,
        consentVersion: latestConsent.consentVersion,
        consentStatus: latestConsent.status,
      });
    }

    const allowed = permissions.staffResearchUse;
    return buildDecision({
      allowed,
      audience,
      role,
      purpose,
      source,
      reason: allowed
        ? "Staff research access is authorized by active consent."
        : "Staff research consent has been withdrawn.",
      permissions,
      consentVersion: latestConsent.consentVersion,
      consentStatus: latestConsent.status,
    });
  }

  if (audience === AUDIENCES.PUBLIC_EXHIBIT_EDITOR) {
    if (purpose === PURPOSES.TRANSLATE) {
      const allowed = permissions.publicUse && permissions.publicTranslation;
      return buildDecision({
        allowed,
        audience,
        role,
        purpose,
        source,
        reason: allowed
          ? "Public exhibit translation is permitted by current consent."
          : "Public exhibit translation is denied: staff credentials cannot override withdrawn public/translation consent for public output.",
        permissions,
        consentVersion: latestConsent.consentVersion,
        consentStatus: latestConsent.status,
      });
    }

    const allowed = permissions.publicUse;
    return buildDecision({
      allowed,
      audience,
      role,
      purpose,
      source,
      reason: allowed
        ? "Public exhibit use is permitted by current consent."
        : "Public consent has been withdrawn. Staff credentials do not override public restrictions for a public exhibit output.",
      permissions,
      consentVersion: latestConsent.consentVersion,
      consentStatus: latestConsent.status,
    });
  }

  // Default: VISITOR (public audience)
  if (purpose === PURPOSES.TRANSLATE) {
    const allowed = permissions.publicUse && permissions.publicTranslation;
    return buildDecision({
      allowed,
      audience,
      role,
      purpose,
      source,
      reason: allowed
        ? "Public translation is permitted by current consent."
        : "Public translation consent has been withdrawn.",
      permissions,
      consentVersion: latestConsent.consentVersion,
      consentStatus: latestConsent.status,
    });
  }

  const allowed = permissions.publicUse;
  return buildDecision({
    allowed,
    audience,
    role,
    purpose,
    source,
    reason: allowed
      ? "Public use is permitted by current consent."
      : isWithdrawn
        ? "Public consent has been withdrawn"
        : "Public use is not permitted for this source.",
    permissions,
    consentVersion: latestConsent.consentVersion,
    consentStatus: latestConsent.status,
  });
};

const evaluateWithoutConsent = ({ source, audience, role, purpose }) => {
  const sourceActive = source.status === "active";
  const permissions = {
    publicUse: sourceActive && Boolean(source.accessPermissions.publicAccess),
    staffResearchUse: sourceActive && Boolean(source.accessPermissions.staffResearch),
    publicTranslation:
      sourceActive && Boolean(source.accessPermissions.translationAllowed),
  };

  let allowed = false;
  let reason = "";

  if (!sourceActive) {
    allowed = false;
    reason = `Independent public source is currently ${source.status}.`;
  } else if (audience === AUDIENCES.STAFF_RESEARCHER && purpose !== PURPOSES.TRANSLATE) {
    allowed = permissions.staffResearchUse;
    reason = allowed
      ? "Independent public source is available for staff research."
      : "Staff research access is disabled for this source.";
  } else if (purpose === PURPOSES.TRANSLATE) {
    allowed = permissions.publicUse && permissions.publicTranslation;
    reason = allowed
      ? "Independent public source allows translation."
      : "Translation is not allowed for this public source.";
  } else {
    allowed = permissions.publicUse;
    reason = allowed
      ? "Independent public source remains publicly accessible without individual consent."
      : "Public access is disabled for this source.";
  }

  return buildDecision({
    allowed,
    audience,
    role,
    purpose,
    source,
    reason,
    permissions,
    consentVersion: null,
    consentStatus: "not_required",
  });
};

export const evaluateSourceAccess = async ({
  sourceId,
  audience,
  role,
  purpose,
  actor,
  recordAudit = false,
}) => {
  assertValidObjectId(sourceId);
  const normalizedAudience = normalizeAudience(audience);
  const normalizedPurpose = normalizePurpose(purpose, normalizedAudience);
  const resolvedRole =
    typeof role === "string" && role.trim()
      ? role.trim().toLowerCase()
      : DEFAULT_ROLE_BY_AUDIENCE[normalizedAudience];

  const source = await Source.findById(sourceId).lean();
  if (!source) {
    throw new AppError("Source document not found.", 404, "SOURCE_NOT_FOUND");
  }

  let decision;
  if (!source.accessPermissions.consentRequired) {
    decision = evaluateWithoutConsent({
      source,
      audience: normalizedAudience,
      role: resolvedRole,
      purpose: normalizedPurpose,
    });
  } else {
    const latestConsent = await Consent.findOne({ sourceId: source._id })
      .sort({ consentVersion: -1 })
      .lean();
    decision = evaluateWithConsent({
      source,
      latestConsent,
      audience: normalizedAudience,
      role: resolvedRole,
      purpose: normalizedPurpose,
    });
  }

  if (recordAudit) {
    await AuditLog.create({
      eventType: "CONSENT_ACCESS_CHECKED",
      actor: actor || resolvedRole,
      sourceId: source._id,
      audience: normalizedAudience,
      action: `Evaluated ${normalizedAudience} access (${normalizedPurpose}) for ${source.title}: ${decision.allowed ? "ALLOWED" : "DENIED"}`,
      timestamp: new Date(),
      metadata: {
        role: resolvedRole,
        purpose: normalizedPurpose,
        allowed: decision.allowed,
        previousConsentVersion: decision.consentVersion,
        newConsentVersion: decision.consentVersion,
        changedPermissions: null,
        decisionExplanation: decision.reason,
      },
    });
  }

  return decision;
};

export const evaluateDerivedDocumentAccess = async ({
  documentIdOrSlug,
  audience,
  role,
  purpose,
  actor,
  recordAudit = false,
}) => {
  const normalizedAudience = normalizeAudience(audience);
  const normalizedPurpose = normalizePurpose(purpose, normalizedAudience);
  const resolvedRole =
    typeof role === "string" && role.trim()
      ? role.trim().toLowerCase()
      : DEFAULT_ROLE_BY_AUDIENCE[normalizedAudience];

  const query =
    OBJECT_ID_REGEX.test(documentIdOrSlug) &&
    mongoose.Types.ObjectId.isValid(documentIdOrSlug)
      ? { _id: documentIdOrSlug }
      : { slug: String(documentIdOrSlug).trim().toLowerCase() };

  const derivedDoc = await DerivedContent.findOne(query).lean();
  if (!derivedDoc) {
    throw new AppError(
      "Derived document not found.",
      404,
      "DERIVED_DOCUMENT_NOT_FOUND",
    );
  }

  // Collect all unique root source IDs from sourceLineage (falling back to sourceIds).
  const rootSourceIdSet = new Set();
  for (const entry of derivedDoc.sourceLineage || []) {
    rootSourceIdSet.add(entry.sourceId.toString());
  }
  for (const id of derivedDoc.sourceIds || []) {
    rootSourceIdSet.add(id.toString());
  }

  const rootSourceIds = Array.from(rootSourceIdSet);

  // Fail closed when provenance is missing.
  if (rootSourceIds.length === 0) {
    return {
      allowed: false,
      audience: normalizedAudience,
      role: resolvedRole,
      purpose: normalizedPurpose,
      documentId: derivedDoc._id.toString(),
      documentSlug: derivedDoc.slug,
      documentTitle: derivedDoc.title,
      documentType: derivedDoc.documentType,
      allowedSourceIds: [],
      restrictedSourceIds: [],
      consentVersions: {},
      reason:
        "Access denied: document has missing or invalid source provenance (fail-closed).",
      sourceEvaluations: [],
      content: null,
    };
  }

  const evaluations = await Promise.all(
    rootSourceIds.map(async (sourceId) => {
      try {
        return await evaluateSourceAccess({
          sourceId,
          audience: normalizedAudience,
          role: resolvedRole,
          purpose: normalizedPurpose,
          actor: actor || resolvedRole,
          recordAudit,
        });
      } catch (error) {
        if (error instanceof AppError && error.code === "SOURCE_NOT_FOUND") {
          return {
            allowed: false,
            audience: normalizedAudience,
            role: resolvedRole,
            purpose: normalizedPurpose,
            sourceId,
            sourceSlug: null,
            sourceTitle: "Missing provenance source",
            owner: null,
            consentRequired: true,
            isIndependentPublicSource: false,
            reason:
              "Provenance source record is missing from the archive (fail-closed).",
            permissions: {
              publicUse: false,
              staffResearchUse: false,
              publicTranslation: false,
            },
            consentVersion: null,
            consentStatus: "missing",
          };
        }
        throw error;
      }
    }),
  );

  const allowedSourceIds = [];
  const restrictedSourceIds = [];
  const consentVersions = {};

  for (const evaluation of evaluations) {
    consentVersions[evaluation.sourceId] = evaluation.consentVersion;
    if (evaluation.allowed) {
      allowedSourceIds.push(evaluation.sourceId);
    } else {
      restrictedSourceIds.push(evaluation.sourceId);
    }
  }

  const allowed = restrictedSourceIds.length === 0;
  const restrictedTitles = evaluations
    .filter((e) => !e.allowed)
    .map((e) => e.sourceTitle)
    .join(", ");

  const reason = allowed
    ? "All contributing root sources permit access for this audience and purpose."
    : `Access denied because contributing source(s) are restricted for ${normalizedAudience}: ${restrictedTitles}.`;

  return {
    allowed,
    audience: normalizedAudience,
    role: resolvedRole,
    purpose: normalizedPurpose,
    documentId: derivedDoc._id.toString(),
    documentSlug: derivedDoc.slug,
    documentTitle: derivedDoc.title,
    documentType: derivedDoc.documentType,
    allowedSourceIds,
    restrictedSourceIds,
    consentVersions,
    reason,
    sourceEvaluations: evaluations,
    // Fail-closed: never return mixed-source content if any contributing source is restricted.
    content: allowed ? derivedDoc.content : null,
  };
};
