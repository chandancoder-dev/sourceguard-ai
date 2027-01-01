import {
  createSession,
  deleteSession,
  getSessionById,
  getSessionMessages,
  listSessions,
  resetSession,
  sendMessage,
} from "../services/chatbotService.js";

const getHeaderSubject = (req) =>
  req.header("x-demo-subject") || req.body?.subjectId || req.query?.subjectId;

const getHeaderAudience = (req) =>
  req.header("x-demo-audience") || req.body?.audience || req.query?.audience;

export const handleCreateSession = async (req, res) => {
  const body = req.body || {};
  const session = await createSession({
    title: body.title,
    audience: body.audience,
    requestingRole: body.requestingRole || body.role,
    purpose: body.purpose,
    subjectId: body.subjectId || req.header("x-demo-subject"),
  });

  res.status(201).json({
    status: "ok",
    session,
  });
};

export const handleListSessions = async (req, res) => {
  const result = await listSessions({
    audience: req.query.audience,
    subjectId: req.query.subjectId || req.header("x-demo-subject"),
  });

  res.status(200).json({
    status: "ok",
    ...result,
  });
};

export const handleGetSessionById = async (req, res) => {
  const session = await getSessionById({
    sessionId: req.params.sessionId,
    requesterAudience: getHeaderAudience(req),
    requesterSubjectId: getHeaderSubject(req),
  });

  res.status(200).json({
    status: "ok",
    session,
  });
};

export const handleSendMessage = async (req, res) => {
  const body = req.body || {};
  const result = await sendMessage({
    sessionId: req.params.sessionId,
    question: body.question || body.message,
    requesterAudience: getHeaderAudience(req),
    requesterRole: body.requestingRole || body.role,
    requesterSubjectId: getHeaderSubject(req),
  });

  res.status(200).json({
    status: "ok",
    ...result,
  });
};

export const handleGetSessionMessages = async (req, res) => {
  const result = await getSessionMessages({
    sessionId: req.params.sessionId,
    requesterAudience: getHeaderAudience(req),
    requesterSubjectId: getHeaderSubject(req),
  });

  res.status(200).json({
    status: "ok",
    ...result,
  });
};

export const handleResetSession = async (req, res) => {
  const result = await resetSession({
    sessionId: req.params.sessionId,
    requesterAudience: getHeaderAudience(req),
    requesterSubjectId: getHeaderSubject(req),
  });

  res.status(200).json({
    status: "ok",
    ...result,
  });
};

export const handleDeleteSession = async (req, res) => {
  const result = await deleteSession({
    sessionId: req.params.sessionId,
    requesterAudience: getHeaderAudience(req),
    requesterSubjectId: getHeaderSubject(req),
  });

  res.status(200).json({
    status: "ok",
    ...result,
  });
};
