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
    status: {
      type: String,
      required: true,
      enum: {
        values: ["active", "withdrawn"],
        message: "Invalid consent status: {VALUE}",
      },
      default: "active",
    },
    withdrawnAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

consentSchema.index({ subjectId: 1, sourceId: 1, consentVersion: 1 }, { unique: true });
consentSchema.index({ sourceId: 1, status: 1 });

const Consent = mongoose.models.Consent || mongoose.model("Consent", consentSchema);

export default Consent;
