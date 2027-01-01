import mongoose from "mongoose";
import { AuditLog } from "../models/index.js";
import { AppError } from "../utils/errors.js";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export const handleListAuditLogs = async (req, res) => {
  const filter = {};

  if (req.query.eventType) {
    filter.eventType = String(req.query.eventType).trim();
  }
  if (req.query.audience) {
    filter.audience = String(req.query.audience).trim();
  }
  if (req.query.sourceId) {
    const sid = String(req.query.sourceId).trim();
    if (!OBJECT_ID_REGEX.test(sid) || !mongoose.Types.ObjectId.isValid(sid)) {
      throw new AppError("Invalid sourceId filter.", 400, "INVALID_SOURCE_ID");
    }
    filter.$or = [{ sourceId: sid }, { sourceIds: sid }];
  }

  const parsedLimit = Number.parseInt(req.query.limit || "50", 10);
  const limit = Number.isNaN(parsedLimit)
    ? 50
    : Math.min(Math.max(parsedLimit, 1), 200);

  const logs = await AuditLog.find(filter)
    .sort({ timestamp: -1 })
    .limit(limit)
    .lean();

  res.status(200).json({
    status: "ok",
    count: logs.length,
    logs: logs.map((log) => ({
      id: log._id.toString(),
      eventType: log.eventType,
      actor: log.actor,
      sourceId: log.sourceId ? log.sourceId.toString() : null,
      sourceIds: (log.sourceIds || []).map((id) => id.toString()),
      audience: log.audience,
      purpose: log.purpose ?? null,
      cacheId: log.cacheId ? log.cacheId.toString() : null,
      accessDecision: log.accessDecision ?? null,
      decisionReason: log.decisionReason ?? null,
      action: log.action,
      timestamp: log.timestamp,
      metadata: log.metadata || {},
    })),
  });
};

export const handleGetAuditLogById = async (req, res) => {
  const { id } = req.params;
  if (!id || !OBJECT_ID_REGEX.test(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(
      "Invalid audit log id. Expected a 24-character hexadecimal ObjectId.",
      400,
      "INVALID_AUDIT_ID",
    );
  }

  const log = await AuditLog.findById(id).lean();
  if (!log) {
    throw new AppError("Audit log not found.", 404, "AUDIT_LOG_NOT_FOUND");
  }

  res.status(200).json({
    status: "ok",
    log: {
      id: log._id.toString(),
      eventType: log.eventType,
      actor: log.actor,
      sourceId: log.sourceId ? log.sourceId.toString() : null,
      sourceIds: (log.sourceIds || []).map((sid) => sid.toString()),
      audience: log.audience,
      purpose: log.purpose ?? null,
      cacheId: log.cacheId ? log.cacheId.toString() : null,
      accessDecision: log.accessDecision ?? null,
      decisionReason: log.decisionReason ?? null,
      action: log.action,
      timestamp: log.timestamp,
      metadata: log.metadata || {},
    },
  });
};
