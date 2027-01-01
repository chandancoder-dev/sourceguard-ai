import mongoose from "mongoose";

const parentReferenceSchema = new mongoose.Schema(
  {
    documentId: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, "parent documentId is required"],
      refPath: "parentDocumentIds.documentModel",
    },
    documentModel: {
      type: String,
      required: [true, "parent documentModel is required"],
      enum: {
        values: ["Source", "DerivedContent"],
        message: "Invalid documentModel: {VALUE}",
      },
    },
    slug: {
      type: String,
      required: [true, "parent slug is required"],
      lowercase: true,
      trim: true,
    },
    title: {
      type: String,
      required: [true, "parent title is required"],
      trim: true,
    },
  },
  { _id: false },
);

const lineageEntrySchema = new mongoose.Schema(
  {
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Source",
      required: [true, "lineage sourceId is required"],
    },
    sourceSlug: {
      type: String,
      required: [true, "lineage sourceSlug is required"],
      lowercase: true,
      trim: true,
    },
    sourceTitle: {
      type: String,
      required: [true, "lineage sourceTitle is required"],
      trim: true,
    },
    path: {
      type: [String],
      required: [true, "lineage path is required"],
      validate: {
        validator: (value) => Array.isArray(value) && value.length >= 2,
        message: "lineage path must contain at least the root source and derived document slugs",
      },
    },
    depth: {
      type: Number,
      required: [true, "lineage depth is required"],
      min: [1, "lineage depth must be at least 1"],
    },
  },
  { _id: false },
);

const derivedContentSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: [true, "Derived content slug is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9-]+$/, "Derived content slug must contain only lowercase letters, numbers, and hyphens"],
    },
    title: {
      type: String,
      required: [true, "Derived content title is required"],
      trim: true,
      minlength: [2, "Derived content title must be at least 2 characters"],
      maxlength: [200, "Derived content title must be at most 200 characters"],
    },
    content: {
      type: String,
      required: [true, "Derived content body is required"],
      trim: true,
    },
    documentType: {
      type: String,
      required: [true, "documentType is required"],
      enum: {
        values: [
          "transcript",
          "tour_caption",
          "translation",
          "chatbot_response",
          "summary",
          "other",
        ],
        message: "Invalid documentType: {VALUE}",
      },
    },
    parentDocumentIds: {
      type: [parentReferenceSchema],
      required: true,
      validate: {
        validator: (value) => Array.isArray(value) && value.length > 0,
        message: "Derived content must reference at least one parent document",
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
      validate: {
        validator: (value) => Array.isArray(value) && value.length > 0,
        message: "Derived content must preserve at least one original sourceId",
      },
    },
    sourceLineage: {
      type: [lineageEntrySchema],
      required: true,
      validate: {
        validator: (value) => Array.isArray(value) && value.length > 0,
        message: "Derived content must preserve at least one sourceLineage entry",
      },
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

derivedContentSchema.index({ sourceIds: 1 });
derivedContentSchema.index({ documentType: 1 });
derivedContentSchema.index({ "parentDocumentIds.documentId": 1 });

const DerivedContent =
  mongoose.models.DerivedContent || mongoose.model("DerivedContent", derivedContentSchema);

export default DerivedContent;
