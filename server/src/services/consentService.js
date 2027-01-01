import mongoose from "mongoose";
import { AuditLog, Consent, Source } from "../models/index.js";
import { AppError } from "../utils/errors.js";
import { invalidateAffectedCacheEntries } from "./cacheService.js";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const assertValidObjectId = (id) => {
  if (!id || !OBJECT_ID_REGEX.test(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(
      "Invalid sourceId. Expected a 24-character hexadecimal ObjectId.",
      400,
      "INVALID_SOURCE_ID",
    );
  }
};

const formatConsent = (doc) => ({
  id: doc._id.toString(),
  subjectId: doc.subjectId,
  sourceId: doc.sourceId.toString(),
  permissions: {
    publicUse: Boolean(doc.publicUse),
    staffResearchUse: Boolean(doc.staffResearchUse),
    publicTranslation: Boolean(doc.publicTranslation),
  },
  publicUse: Boolean(doc.publicUse),
  staffResearchUse: Boolean(doc.staffResearchUse),
  publicTranslation: Boolean(doc.publicTranslation),
  consentVersion: doc.consentVersion,
  previousVersion: doc.previousVersion ?? null,
  status: doc.status,
  withdrawnAt: doc.withdrawnAt ?? null,
  reason: doc.reason ?? null,
  changedBy: doc.changedBy ?? "system",
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

/**
 * Simulated identity verification for the HackOrbit hackathon demo.
 * Production deployments MUST replace this with cryptographically verified
 * authentication/session middleware (e.g., signed JWT / OAuth identity provider).
 */
const verifyDemoSubjectOwnership = (source, latestConsent, requestedSubjectId) => {
  const normalizedRequested = requestedSubjectId
    ? String(requestedSubjectId).trim().toLowerCase()
    : latestConsent.subjectId;

  const ownerNormalized = source.owner.trim().toLowerCase();

  if (normalizedRequested !== latestConsent.subjectId) {
    throw new AppError(
      "Demo identity check failed: requesting subject does not match the consent subject.",
      403,
      "SUBJECT_MISMATCH",
    );
  }

  if (ownerNormalized !== latestConsent.subjectId) {
    throw new AppError(
      "Source ownership verification failed for this consent subject.",
      403,
      "OWNER_MISMATCH",
    );
  }

  return normalizedRequested;
};

export const listConsents = async () => {
  const latestConsents = await Consent.aggregate([
    { $sort: { consentVersion: -1 } },
    {
      $group: {
        _id: "$sourceId",
        latest: { $first: "$$ROOT" },
        versionCount: { $sum: 1 },
      },
    },
  ]);

  const sourceIds = latestConsents.map((item) => item._id);
  const sources = await Source.find({ _id: { $in: sourceIds } }).lean();
  const sourceMap = new Map(sources.map((s) => [s._id.toString(), s]));

  const items = latestConsents.map((entry) => {
    const source = sourceMap.get(entry._id.toString());
    return {
      source: source
        ? {
            id: source._id.toString(),
            slug: source.slug,
            title: source.title,
            owner: source.owner,
            sourceType: source.sourceType,
            isIndependentPublicSource: source.isIndependentPublicSource,
          }
        : null,
      versionCount: entry.versionCount,
      consent: formatConsent(entry.latest),
    };
  });

  return {
    count: items.length,
    consents: items,
  };
};

export const getConsentBySourceId = async (sourceId) => {
  assertValidObjectId(sourceId);

  const source = await Source.findById(sourceId).lean();
  if (!source) {
    throw new AppError("Source document not found.", 404, "SOURCE_NOT_FOUND");
  }

  const latestConsent = await Consent.findOne({ sourceId: source._id })
    .sort({ consentVersion: -1 })
    .lean();

  if (!latestConsent) {
    return {
      source: {
        id: source._id.toString(),
        slug: source.slug,
        title: source.title,
        owner: source.owner,
        consentRequired: source.accessPermissions.consentRequired,
        isIndependentPublicSource: source.isIndependentPublicSource,
      },
      consent: null,
      message: source.accessPermissions.consentRequired
        ? "No consent record exists for this source."
        : "Independent public source does not require individual consent.",
    };
  }

  return {
    source: {
      id: source._id.toString(),
      slug: source.slug,
      title: source.title,
      owner: source.owner,
      consentRequired: source.accessPermissions.consentRequired,
      isIndependentPublicSource: source.isIndependentPublicSource,
    },
    consent: formatConsent(latestConsent),
  };
};

export const getConsentHistory = async (sourceId) => {
  assertValidObjectId(sourceId);

  const source = await Source.findById(sourceId).lean();
  if (!source) {
    throw new AppError("Source document not found.", 404, "SOURCE_NOT_FOUND");
  }

  const versions = await Consent.find({ sourceId: source._id })
    .sort({ consentVersion: -1 })
    .lean();

  return {
    source: {
      id: source._id.toString(),
      slug: source.slug,
      title: source.title,
      owner: source.owner,
    },
    versionCount: versions.length,
    history: versions.map(formatConsent),
  };
};

export const withdrawPublicConsent = async ({
  sourceId,
  subjectId,
  actor,
  reason,
}) => {
  assertValidObjectId(sourceId);

  const session = await mongoose.startSession();

  try {
    let outcome;

    await session.withTransaction(async () => {
      const source = await Source.findById(sourceId).session(session);
      if (!source) {
        throw new AppError("Source document not found.", 404, "SOURCE_NOT_FOUND");
      }

      if (!source.accessPermissions.consentRequired) {
        throw new AppError(
          "This source is an independent public record and does not use individual consent.",
          400,
          "CONSENT_NOT_REQUIRED",
        );
      }

      const latestConsent = await Consent.findOne({ sourceId: source._id })
        .sort({ consentVersion: -1 })
        .session(session);

      if (!latestConsent) {
        throw new AppError(
          "No consent record exists for this source.",
          404,
          "CONSENT_NOT_FOUND",
        );
      }

      const verifiedSubject = verifyDemoSubjectOwnership(
        source,
        latestConsent,
        subjectId,
      );

      // Idempotency guard: repeated withdrawal requests do not create duplicate versions or audit events.
      if (
        latestConsent.publicUse === false &&
        latestConsent.publicTranslation === false &&
        (latestConsent.status === "partially_withdrawn" ||
          latestConsent.status === "withdrawn")
      ) {
        outcome = {
          alreadyWithdrawn: true,
          versionChanged: false,
          previousVersion: latestConsent.previousVersion ?? latestConsent.consentVersion,
          consent: formatConsent(latestConsent),
          auditEventsCreated: [],
        };
        return;
      }

      const previousVersion = latestConsent.consentVersion;
      const newVersion = previousVersion + 1;
      const staffResearchRetained = Boolean(latestConsent.staffResearchUse);
      const translationWasEnabled = Boolean(latestConsent.publicTranslation);
      const publicUseWasEnabled = Boolean(latestConsent.publicUse);
      const withdrawnAt = new Date();
      const withdrawalActor = actor ? String(actor).trim() : verifiedSubject;
      const withdrawalReason =
        reason && String(reason).trim()
          ? String(reason).trim()
          : "Public consent withdrawn by subject; authorized staff research access retained.";
      const nextStatus = staffResearchRetained ? "partially_withdrawn" : "withdrawn";

      const [updatedConsent] = await Consent.create(
        [
          {
            subjectId: latestConsent.subjectId,
            sourceId: source._id,
            publicUse: false,
            staffResearchUse: staffResearchRetained,
            publicTranslation: false,
            consentVersion: newVersion,
            previousVersion,
            status: nextStatus,
            withdrawnAt,
            reason: withdrawalReason,
            changedBy: withdrawalActor,
          },
        ],
        { session },
      );

      // Keep Source summary permissions aligned with the latest consent version.
      source.accessPermissions.publicAccess = false;
      source.accessPermissions.translationAllowed = false;
      source.accessPermissions.staffResearch = staffResearchRetained;
      await source.save({ session });

      const changedPermissions = {
        publicUse: { from: publicUseWasEnabled, to: false },
        publicTranslation: { from: translationWasEnabled, to: false },
        staffResearchUse: { from: staffResearchRetained, to: staffResearchRetained },
      };

      const auditEntries = [
        {
          eventType: "PUBLIC_CONSENT_WITHDRAWN",
          actor: withdrawalActor,
          sourceId: source._id,
          audience: "VISITOR",
          action: `Public consent withdrawn for ${source.title} (v${previousVersion} -> v${newVersion})`,
          timestamp: withdrawnAt,
          metadata: {
            subjectId: verifiedSubject,
            previousConsentVersion: previousVersion,
            newConsentVersion: newVersion,
            changedPermissions,
            decisionExplanation: withdrawalReason,
          },
        },
      ];

      if (translationWasEnabled) {
        auditEntries.push({
          eventType: "PUBLIC_TRANSLATION_WITHDRAWN",
          actor: withdrawalActor,
          sourceId: source._id,
          audience: "PUBLIC_EXHIBIT_EDITOR",
          action: `Public translation permission withdrawn for ${source.title} (v${previousVersion} -> v${newVersion})`,
          timestamp: withdrawnAt,
          metadata: {
            subjectId: verifiedSubject,
            previousConsentVersion: previousVersion,
            newConsentVersion: newVersion,
            changedPermissions: {
              publicTranslation: { from: true, to: false },
            },
            decisionExplanation:
              "Public translation disabled alongside public consent withdrawal.",
          },
        });
      }

      if (staffResearchRetained) {
        auditEntries.push({
          eventType: "STAFF_RESEARCH_RETAINED",
          actor: withdrawalActor,
          sourceId: source._id,
          audience: "STAFF_RESEARCHER",
          action: `Staff research access retained for ${source.title} (v${newVersion})`,
          timestamp: withdrawnAt,
          metadata: {
            subjectId: verifiedSubject,
            previousConsentVersion: previousVersion,
            newConsentVersion: newVersion,
            changedPermissions: {
              staffResearchUse: { from: true, to: true },
            },
            decisionExplanation:
              "Partial withdrawal preserved authorized staff research access.",
          },
        });
      }

      await AuditLog.insertMany(auditEntries, { session });

      // Invalidate affected public & translation cache entries inside the same transaction.
      // Staff research caches are preserved when staffResearchRetained is true.
      const invalidationAudiences = staffResearchRetained
        ? ["VISITOR", "PUBLIC_EXHIBIT_EDITOR"]
        : ["VISITOR", "PUBLIC_EXHIBIT_EDITOR", "STAFF_RESEARCHER"];

      const cacheInvalidation = await invalidateAffectedCacheEntries({
        sourceIds: [source._id.toString()],
        audiences: invalidationAudiences,
        includeTranslationPurpose: true,
        reason: `Public consent withdrawn for ${source.title} (v${previousVersion} -> v${newVersion}).`,
        invalidatedBy: withdrawalActor,
        session,
      });

      outcome = {
        alreadyWithdrawn: false,
        versionChanged: true,
        previousVersion,
        consent: formatConsent(updatedConsent),
        auditEventsCreated: auditEntries.map((entry) => entry.eventType),
        invalidatedCacheCount: cacheInvalidation.invalidatedCount,
        invalidatedCacheIds: cacheInvalidation.invalidatedIds,
      };
    });

    return outcome;
  } finally {
    await session.endSession();
  }
};
