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
auditLogSchema.index({ eventType: 1, timestamp: -1 });
auditLogSchema.index({ eventKey: 1 }, { unique: true, sparse: true });

const AuditLog = mongoose.models.AuditLog || mongoose.model("AuditLog", auditLogSchema);

export default AuditLog;
