import mongoose from "mongoose";

const accessPermissionsSchema = new mongoose.Schema(
  {
    publicAccess: {
      type: Boolean,
      required: true,
      default: false,
    },
    staffResearch: {
      type: Boolean,
      required: true,
      default: true,
    },
    translationAllowed: {
      type: Boolean,
      required: true,
      default: false,
    },
    consentRequired: {
      type: Boolean,
      required: true,
      default: true,
    },
  },
  { _id: false },
);

const sourceSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: [true, "Source slug is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[a-z0-9-]+$/, "Source slug must contain only lowercase letters, numbers, and hyphens"],
    },
    title: {
      type: String,
      required: [true, "Source title is required"],
      trim: true,
      minlength: [2, "Source title must be at least 2 characters"],
      maxlength: [200, "Source title must be at most 200 characters"],
    },
    sourceType: {
      type: String,
      required: [true, "sourceType is required"],
      enum: {
        values: ["original_interview", "public_record", "archival_document"],
        message: "Invalid sourceType: {VALUE}",
      },
    },
    content: {
      type: String,
      required: [true, "Source content is required"],
      trim: true,
    },
    description: {
      type: String,
      required: [true, "Source description is required"],
      trim: true,
      maxlength: [1000, "Source description must be at most 1000 characters"],
    },
    owner: {
      type: String,
      required: [true, "Source owner is required"],
      trim: true,
      maxlength: [200, "Source owner must be at most 200 characters"],
    },
    accessPermissions: {
      type: accessPermissionsSchema,
      required: true,
      default: () => ({}),
    },
    isIndependentPublicSource: {
      type: Boolean,
      required: true,
      default: false,
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: ["active", "archived", "withdrawn", "restricted"],
        message: "Invalid source status: {VALUE}",
      },
      default: "active",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

sourceSchema.index({ sourceType: 1, status: 1 });
sourceSchema.index({ owner: 1 });
sourceSchema.index({ isIndependentPublicSource: 1 });

const Source = mongoose.models.Source || mongoose.model("Source", sourceSchema);

export default Source;
