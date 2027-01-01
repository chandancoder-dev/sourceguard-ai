import mongoose from "mongoose";

const chatMessageSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: [true, "sessionId is required"],
      trim: true,
      index: true,
    },
    role: {
      type: String,
      required: [true, "role is required"],
      enum: {
        values: ["user", "assistant"],
        message: "Invalid chat message role: {VALUE}",
      },
    },
    content: {
      type: String,
      required: [true, "content is required"],
      trim: true,
    },
    sourceReferences: {
      type: mongoose.Schema.Types.Mixed,
      default: () => [],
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
    consentSnapshot: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    accessDecision: {
      type: String,
      enum: {
        values: ["ALLOWED", "PARTIAL", "DENIED", "SUPPRESSED", null],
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
    createdAt: {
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

chatMessageSchema.index({ sessionId: 1, createdAt: 1 });
chatMessageSchema.index({ sourceIds: 1, createdAt: -1 });

const ChatMessage =
  mongoose.models.ChatMessage || mongoose.model("ChatMessage", chatMessageSchema);

export default ChatMessage;
