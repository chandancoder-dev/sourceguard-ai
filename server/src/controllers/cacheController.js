import {
  expireOutdatedEntries,
  getCacheEntryStatus,
  getCacheStats,
  invalidateAffectedCacheEntries,
} from "../services/cacheService.js";
import { AppError } from "../utils/errors.js";

export const handleGetCacheStats = async (req, res) => {
  const stats = await getCacheStats();
  res.status(200).json({
    status: "ok",
    stats,
  });
};

export const handleGetCacheStatus = async (req, res) => {
  const entry = await getCacheEntryStatus(req.params.id);
  res.status(200).json({
    status: "ok",
    cache: entry,
  });
};

export const handleInvalidateCache = async (req, res) => {
  const body = req.body || {};

  if (body.expireOnly) {
    const result = await expireOutdatedEntries(body.invalidatedBy || "admin");
    return res.status(200).json({
      status: "ok",
      ...result,
    });
  }

  if (!Array.isArray(body.sourceIds) || body.sourceIds.length === 0) {
    throw new AppError(
      "sourceIds must be a non-empty array of MongoDB ObjectIds.",
      400,
      "INVALID_SOURCE_IDS",
    );
  }

  const result = await invalidateAffectedCacheEntries({
    sourceIds: body.sourceIds,
    audiences: body.audiences || null,
    purposes: body.purposes || null,
    includeTranslationPurpose: Boolean(body.includeTranslationPurpose),
    reason: body.reason || "Manual cache invalidation requested.",
    invalidatedBy: body.invalidatedBy || "admin",
  });

  return res.status(200).json({
    status: "ok",
    ...result,
  });
};
