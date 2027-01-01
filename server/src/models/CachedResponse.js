import mongoose from "mongoose";

const cachedLineageEntrySchema = new mongoose.Schema(
  {
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Source",
      required: true,
    },
    sourceSlug: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    sourceTitle: {
      type: String,
      required: true,
      trim: true,
    },
    path: {
      type: [String],
      default: [],
    },
    depth: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false },
);

const cachedResponseSchema = new mongoose.Schema(
  {
    cacheKey: {
      type: String,
      required: [true, "cacheKey is required"],
      unique: true,
      trim: true,
    },
    query: {
      type: String,
      required: [true, "query is required"],
      trim: true,
    },
    normalizedQuery: {
      type: String,
      required: [true, "normalizedQuery is required"],
      trim: true,
      lowercase: true,
    },
    response: {
      type: String,
      default: null,
    },
    audience: {
      type: String,
      required: [true, "audience is required"],
      enum: {
        values: ["VISITOR", "STAFF_RESEARCHER", "PUBLIC_EXHIBIT_EDITOR"],
        message: "Invalid cache audience: {VALUE}",
      },
    },
    requestingRole: {
      type: String,
      required: [true, "requestingRole is required"],
      trim: true,
      lowercase: true,
    },
    purpose: {
      type: String,
      required: [true, "purpose is required"],
      enum: {
        values: ["view", "research", "exhibit", "translate", "chatbot_response"],
        message: "Invalid cache purpose: {VALUE}",
      },
    },
    sourceIds: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: "Source",
        },
      ],
      required: true,
      default: [],
    },
    sourceLineage: {
      type: [cachedLineageEntrySchema],
      default: [],
    },
    consentSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    sourceReferences: {
      type: mongoose.Schema.Types.Mixed,
      default: () => [],
    },
    facts: {
      type: mongoose.Schema.Types.Mixed,
      default: () => [],
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: ["active", "invalidated", "expired"],
        message: "Invalid cache status: {VALUE}",
      },
      default: "active",
    },
    generatedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    invalidatedAt: {
      type: Date,
      default: null,
    },
    invalidationReason: {
      type: String,
      trim: true,
      maxlength: [500, "invalidationReason must be at most 500 characters"],
      default: null,
    },
    invalidatedBy: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// TTL index for automatic expiration of outdated cache entries.
cachedResponseSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
cachedResponseSchema.index({ sourceIds: 1, audience: 1, status: 1 });
cachedResponseSchema.index({ audience: 1, purpose: 1, status: 1 });
cachedResponseSchema.index({ "sourceLineage.sourceId": 1, status: 1 });

const CachedResponse =
  mongoose.models.CachedResponse ||
  mongoose.model("CachedResponse", cachedResponseSchema);

export default CachedResponse;
