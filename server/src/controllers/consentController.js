import {
  getConsentBySourceId,
  getConsentHistory,
  listConsents,
  withdrawPublicConsent,
} from "../services/consentService.js";
import { evaluateSourceAccess } from "../services/permissionService.js";

export const handleListConsents = async (req, res) => {
  const result = await listConsents();
  res.status(200).json({
    status: "ok",
    ...result,
  });
};

export const handleGetConsentBySourceId = async (req, res) => {
  const result = await getConsentBySourceId(req.params.sourceId);
  res.status(200).json({
    status: "ok",
    ...result,
  });
};

export const handleGetConsentHistory = async (req, res) => {
  const result = await getConsentHistory(req.params.sourceId);
  res.status(200).json({
    status: "ok",
    ...result,
  });
};

export const handleWithdrawPublicConsent = async (req, res) => {
  const body = req.body || {};
  const subjectId = body.subjectId || req.header("x-demo-subject");
  const actor = body.actor || subjectId;
  const reason = body.reason;

  const result = await withdrawPublicConsent({
    sourceId: req.params.sourceId,
    subjectId,
    actor,
    reason,
  });

  res.status(200).json({
    status: "ok",
    demoAuthNote:
      "Identity verification is simulated for this hackathon demo via subjectId / x-demo-subject.",
    ...result,
  });
};

export const handleEvaluateSourceAccess = async (req, res) => {
  const body = req.body || {};
  const evaluation = await evaluateSourceAccess({
    sourceId: req.params.sourceId,
    audience: body.audience,
    role: body.role,
    purpose: body.purpose,
    actor: body.actor,
    recordAudit: Boolean(body.recordAudit),
  });

  res.status(200).json(evaluation);
};
