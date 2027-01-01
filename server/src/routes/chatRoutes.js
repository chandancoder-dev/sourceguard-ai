import { Router } from "express";
import {
  handleCreateSession,
  handleDeleteSession,
  handleGetSessionById,
  handleGetSessionMessages,
  handleListSessions,
  handleResetSession,
  handleSendMessage,
} from "../controllers/chatController.js";

const router = Router();

router.post("/chat/sessions", handleCreateSession);
router.get("/chat/sessions", handleListSessions);
router.get("/chat/sessions/:sessionId", handleGetSessionById);
router.post("/chat/sessions/:sessionId/messages", handleSendMessage);
router.get("/chat/sessions/:sessionId/messages", handleGetSessionMessages);
router.delete("/chat/sessions/:sessionId", handleDeleteSession);
router.post("/chat/sessions/:sessionId/reset", handleResetSession);

export default router;
