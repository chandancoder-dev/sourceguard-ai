import mongoose from "mongoose";

const auditLogSchema = new mongoose.Schema(
  {
    eventType: {
      type: String,
      required: [true, "eventType is required"],
      enum: {
        values: [
          "archive_seeded",
          "source_created",
          "source_accessed",
          "lineage_inspected",
          "consent_recorded",
          "consent_withdrawn",
          "system_event",
          "CONSENT_INITIALIZED",
          "PUBLIC_CONSENT_WITHDRAWN",
          "STAFF_RESEARCH_RETAINED",
          "PUBLIC_TRANSLATION_WITHDRAWN",
          "CONSENT_ACCESS_CHECKED",
          "CACHE_CREATED",
          "CACHE_HIT",
          "CACHE_REJECTED",
          "CACHE_INVALIDATED",
          "CACHE_EXPIRED",
          "RETRIEVAL_ALLOWED",
          "RETRIEVAL_DENIED",
        ],
        message: "Invalid eventType: {VALUE}",
      },
    },
    actor: {
      type: String,
      required: [true, "actor is required"],
      trim: true,
      default: "system",
    },
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Source",
      default: null,
    },
    sourceIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Source",
        },
      ],
      default: [],
    },
    audience: {
      type: String,
      required: true,
      enum: {
        values: [
          "public",
          "staff",
          "system",
          "internal",
          "VISITOR",
          "STAFF_RESEARCHER",
          "PUBLIC_EXHIBIT_EDITOR",
        ],
        message: "Invalid audience: {VALUE}",
      },
      default: "system",
    },
    purpose: {
      type: String,
      trim: true,
      default: null,
    },
    cacheId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CachedResponse",
      default: null,
    },
    accessDecision: {
      type: String,
      enum: {
        values: ["ALLOWED", "DENIED", "INVALIDATED", "EXPIRED", "CREATED", null],
        message: "Invalid accessDecision: {VALUE}",
      },
      default: null,
    },
    decisionReason: {
      type: String,
      trim: true,
      maxlength: [500, "decisionReason must be at most 500 characters"],
      default: null,
    },
    action: {
      type: String,
      required: [true, "action is required"],
      trim: true,
      maxlength: [500, "action must be at most 500 characters"],
    },
    eventKey: {
      type: String,
      trim: true,
      default: undefined,
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
  },
  {
    versionKey: false,
  },
);

auditLogSchema.index({ sourceId: 1, timestamp: -1 });
auditLogSchema.index({ sourceIds: 1, timestamp: -1 });
auditLogSchema.index({ cacheId: 1, timestamp: -1 });
auditLogSchema.index({ eventType: 1, timestamp: -1 });
auditLogSchema.index({ eventKey: 1 }, { unique: true, sparse: true });

const AuditLog = mongoose.models.AuditLog || mongoose.model("AuditLog", auditLogSchema);

export default AuditLog;
