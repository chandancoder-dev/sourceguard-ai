import { Router } from "express";
import {
  handleEvaluateSourceAccess,
  handleGetConsentBySourceId,
  handleGetConsentHistory,
  handleListConsents,
  handleWithdrawPublicConsent,
} from "../controllers/consentController.js";

const router = Router();

router.get("/consent", handleListConsents);
router.get("/consent/:sourceId", handleGetConsentBySourceId);
router.get("/consent/:sourceId/history", handleGetConsentHistory);
router.post("/consent/:sourceId/withdraw-public", handleWithdrawPublicConsent);
router.post("/consent/:sourceId/evaluate", handleEvaluateSourceAccess);

export default router;
