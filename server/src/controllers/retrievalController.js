import {
  queryArchive,
  reconstructPublicCaption,
  retrieveDocument,
  retrieveSource,
  translatePublicContent,
} from "../services/retrievalService.js";

export const handleQueryArchive = async (req, res) => {
  const body = req.body || {};
  const result = await queryArchive({
    query: body.query,
    audience: body.audience,
    role: body.role,
    purpose: body.purpose,
    actor: body.actor,
  });

  res.status(200).json({
    status: "ok",
    ...result,
  });
};

export const handleRetrieveSource = async (req, res) => {
  const result = await retrieveSource({
    sourceId: req.params.id,
    audience: req.query.audience,
    role: req.query.role,
    purpose: req.query.purpose,
    actor: req.query.actor,
  });

  res.status(result.allowed ? 200 : 403).json({
    status: result.allowed ? "ok" : "denied",
    ...result,
  });
};

export const handleRetrieveDocument = async (req, res) => {
  const result = await retrieveDocument({
    documentIdOrSlug: req.params.id,
    audience: req.query.audience,
    role: req.query.role,
    purpose: req.query.purpose,
    actor: req.query.actor,
  });

  res.status(result.allowed ? 200 : 403).json({
    status: result.allowed ? "ok" : "denied",
    ...result,
  });
};

export const handleReconstructPublicCaption = async (req, res) => {
  const body = req.body || {};
  const result = await reconstructPublicCaption({
    audience: body.audience,
    role: body.role,
    purpose: body.purpose,
    actor: body.actor,
  });

  res.status(result.allowed ? 200 : 403).json({
    status: result.allowed ? "ok" : "denied",
    ...result,
  });
};

export const handleTranslatePublic = async (req, res) => {
  const body = req.body || {};
  const result = await translatePublicContent({
    audience: body.audience,
    role: body.role,
    targetLanguage: body.targetLanguage,
    documentSlug: body.documentSlug,
    actor: body.actor,
  });

  res.status(200).json({
    status: result.allowed ? "ok" : "restricted_reconstructed",
    ...result,
  });
};
