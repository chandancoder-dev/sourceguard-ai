import { Router } from "express";
import {
  handleGetAuditLogById,
  handleListAuditLogs,
} from "../controllers/auditController.js";

const router = Router();

router.get("/audit", handleListAuditLogs);
router.get("/audit/:id", handleGetAuditLogById);

export default router;
