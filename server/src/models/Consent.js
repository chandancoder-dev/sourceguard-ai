import mongoose from "mongoose";

const consentSchema = new mongoose.Schema(
  {
    subjectId: {
      type: String,
      required: [true, "subjectId is required"],
      lowercase: true,
      trim: true,
    },
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Source",
      required: [true, "sourceId is required"],
    },
    publicUse: {
      type: Boolean,
      required: true,
      default: false,
    },
    staffResearchUse: {
      type: Boolean,
      required: true,
      default: false,
    },
    publicTranslation: {
      type: Boolean,
      required: true,
      default: false,
    },
    consentVersion: {
      type: Number,
      required: true,
      min: [1, "consentVersion must be at least 1"],
      default: 1,
    },
    previousVersion: {
      type: Number,
      min: [1, "previousVersion must be at least 1"],
      default: null,
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: ["active", "partially_withdrawn", "withdrawn"],
        message: "Invalid consent status: {VALUE}",
      },
      default: "active",
    },
    withdrawnAt: {
      type: Date,
      default: null,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: [500, "reason must be at most 500 characters"],
      default: null,
    },
    changedBy: {
      type: String,
      trim: true,
      default: "system",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

consentSchema.index({ subjectId: 1, sourceId: 1, consentVersion: 1 }, { unique: true });
consentSchema.index({ sourceId: 1, consentVersion: -1 });
consentSchema.index({ sourceId: 1, status: 1 });

const Consent = mongoose.models.Consent || mongoose.model("Consent", consentSchema);

export default Consent;
