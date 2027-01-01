import mongoose from "mongoose";

const chatSessionSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: [true, "sessionId is required"],
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: [200, "title must be at most 200 characters"],
      default: "New SourceGuard Conversation",
    },
    audience: {
      type: String,
      required: [true, "audience is required"],
      enum: {
        values: ["VISITOR", "STAFF_RESEARCHER", "PUBLIC_EXHIBIT_EDITOR"],
        message: "Invalid chat session audience: {VALUE}",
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
        message: "Invalid chat session purpose: {VALUE}",
      },
    },
    subjectId: {
      type: String,
      trim: true,
      lowercase: true,
      default: null,
    },
    status: {
      type: String,
      required: true,
      enum: {
        values: ["active", "closed", "reset"],
        message: "Invalid chat session status: {VALUE}",
      },
      default: "active",
    },
    lastMessageAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

chatSessionSchema.index({ audience: 1, requestingRole: 1, status: 1 });
chatSessionSchema.index({ subjectId: 1, updatedAt: -1 });

const ChatSession =
  mongoose.models.ChatSession || mongoose.model("ChatSession", chatSessionSchema);

export default ChatSession;
