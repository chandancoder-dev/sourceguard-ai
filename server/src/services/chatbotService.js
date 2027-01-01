import crypto from "node:crypto";
import { AuditLog, ChatMessage, ChatSession } from "../models/index.js";
import { AppError } from "../utils/errors.js";
import { generateGroundedAnswer } from "./answerGenerator.js";
import { createOpenAIProvider } from "./providerAdapter.js";
import {
  evaluateSourceAccess,
  normalizeAudience,
  normalizePurpose,
} from "./permissionService.js";
import {
  queryArchive,
  reconstructPublicCaption,
  translatePublicContent,
} from "./retrievalService.js";

const DEFAULT_ROLE_BY_AUDIENCE = {
  VISITOR: "visitor",
  STAFF_RESEARCHER: "staff_researcher",
  PUBLIC_EXHIBIT_EDITOR: "exhibit_editor",
};

const SUPPRESSED_TEXT =
  "[Message suppressed: one or more contributing sources are no longer permitted for this audience.]";

const getConfiguredProvider = () => {
  if (!process.env.OPENAI_API_KEY?.trim() || !process.env.OPENAI_MODEL?.trim()) {
    return null;
  }
  return createOpenAIProvider();
};

const detectIntent = (question, audience) => {
  const q = question.toLowerCase();
  if (/spanish|español|traducción|translate/.test(q) && /caption|exhibit/.test(q)) {
    return "spanish_exhibit_caption";
  }
  if (/spanish|español|traducción|translate/.test(q)) {
    return "spanish_translation";
  }
  if (/caption|exhibit/.test(q) && audience === "PUBLIC_EXHIBIT_EDITOR") {
    return "public_exhibit_caption";
  }
  return "archive_query";
};

const formatCitation = (ref, facts = [], consentVersions = {}) => {
  const relatedFact = facts.find((f) => f.sourceId === ref.sourceId);
  return {
    sourceId: ref.sourceId,
    sourceTitle: ref.title,
    sourceType: ref.sourceType || "public_record",
    archiveId: ref.slug || ref.sourceId,
    slug: ref.slug,
    owner: ref.owner,
    classification: ref.classification,
    evidenceSummary: relatedFact ? relatedFact.fact : ref.title,
    consentVersion: consentVersions[ref.sourceId] ?? null,
  };
};

const formatSession = (session) => ({
  sessionId: session.sessionId,
  title: session.title,
  audience: session.audience,
  requestingRole: session.requestingRole,
  purpose: session.purpose,
  subjectId: session.subjectId,
  status: session.status,
  lastMessageAt: session.lastMessageAt,
  createdAt: session.createdAt,
  updatedAt: session.updatedAt,
});

const assertSessionAccess = (session, requesterAudience, requesterSubjectId) => {
  if (!session) {
    throw new AppError("Chat session not found.", 404, "SESSION_NOT_FOUND");
  }

  if (requesterAudience) {
    const normalized = normalizeAudience(requesterAudience);
    if (normalized !== session.audience) {
      throw new AppError(
        "Session audience mismatch. Cross-audience access is forbidden; start a separate session.",
        403,
        "AUDIENCE_MISMATCH",
      );
    }
  }

  if (session.subjectId && requesterSubjectId) {
    if (String(requesterSubjectId).trim().toLowerCase() !== session.subjectId) {
      throw new AppError(
        "Demo session ownership check failed.",
        403,
        "SESSION_OWNERSHIP_MISMATCH",
      );
    }
  }
};

export const createSession = async ({
  title,
  audience,
  requestingRole,
  purpose,
  subjectId = null,
}) => {
  const normalizedAudience = normalizeAudience(audience);
  const normalizedPurpose = normalizePurpose(purpose, normalizedAudience);
  const normalizedRole =
    typeof requestingRole === "string" && requestingRole.trim()
      ? requestingRole.trim().toLowerCase()
      : DEFAULT_ROLE_BY_AUDIENCE[normalizedAudience];

  const session = await ChatSession.create({
    sessionId: crypto.randomUUID(),
    title:
      typeof title === "string" && title.trim()
        ? title.trim()
        : "New SourceGuard Conversation",
    audience: normalizedAudience,
    requestingRole: normalizedRole,
    purpose: normalizedPurpose,
    subjectId: subjectId ? String(subjectId).trim().toLowerCase() : null,
    status: "active",
    lastMessageAt: null,
  });

  return formatSession(session);
};

export const listSessions = async ({ audience, subjectId } = {}) => {
  const filter = {};
  if (audience) {
    filter.audience = normalizeAudience(audience);
  }
  if (subjectId) {
    filter.subjectId = String(subjectId).trim().toLowerCase();
  }

  const sessions = await ChatSession.find(filter)
    .sort({ updatedAt: -1 })
    .limit(100)
    .lean();

  return {
    count: sessions.length,
    sessions: sessions.map(formatSession),
  };
};

export const getSessionById = async ({
  sessionId,
  requesterAudience,
  requesterSubjectId,
}) => {
  const session = await ChatSession.findOne({ sessionId }).lean();
  assertSessionAccess(session, requesterAudience, requesterSubjectId);
  return formatSession(session);
};

export const sendMessage = async ({
  sessionId,
  question,
  requesterAudience,
  requesterRole,
  requesterSubjectId,
  providerAdapter = getConfiguredProvider(),
}) => {
  if (typeof question !== "string" || !question.trim()) {
    throw new AppError(
      "Question is required and must be a non-empty string.",
      400,
      "INVALID_QUESTION",
    );
  }

  const cleanQuestion = question.trim();
  const session = await ChatSession.findOne({ sessionId });
  assertSessionAccess(session, requesterAudience, requesterSubjectId);

  if (session.status !== "active") {
    throw new AppError(
      `Chat session is currently ${session.status}.`,
      400,
      "SESSION_INACTIVE",
    );
  }

  const audience = session.audience;
  const role =
    typeof requesterRole === "string" && requesterRole.trim()
      ? requesterRole.trim().toLowerCase()
      : session.requestingRole;
  const intent = detectIntent(cleanQuestion, audience);

  // Retrieve strictly through existing retrievalService (never direct unrestricted Source queries).
  let draftAnswer = "";
  let facts = [];
  let rawReferences = [];
  let allowedSourceIds = [];
  let restrictedSourceIds = [];
  let consentVersions = {};
  let explanation = "";
  let cacheHit = false;
  let purposeUsed = session.purpose;

  if (intent === "spanish_exhibit_caption" || intent === "spanish_translation") {
    purposeUsed = "translate";
    const translated = await translatePublicContent({
      audience,
      role,
      targetLanguage: "es",
      documentSlug: "spanish-audio-translation",
      actor: session.subjectId || role,
    });
    draftAnswer =
      translated.translatedContent ||
      "No sources currently permit public Spanish translation.";
    rawReferences = translated.references || [];
    allowedSourceIds = translated.allowedSourceIds || [];
    restrictedSourceIds = translated.restrictedSourceIds || [];
    consentVersions = translated.consentVersions || {};
    explanation = translated.explanation;
  } else if (intent === "public_exhibit_caption") {
    purposeUsed = "exhibit";
    const reconstructed = await reconstructPublicCaption({
      audience,
      role,
      purpose: "exhibit",
      actor: session.subjectId || role,
    });
    draftAnswer = reconstructed.caption;
    facts = reconstructed.facts || [];
    rawReferences = reconstructed.references || [];
    allowedSourceIds = reconstructed.allowedSourceIds || [];
    restrictedSourceIds = reconstructed.restrictedSourceIds || [];
    explanation = reconstructed.explanation;
  } else {
    const retrieved = await queryArchive({
      query: cleanQuestion,
      audience,
      role,
      purpose: session.purpose,
      actor: session.subjectId || role,
      useCache: true,
    });
    draftAnswer = retrieved.answer;
    facts = retrieved.facts || [];
    rawReferences = retrieved.references || [];
    allowedSourceIds = retrieved.allowedSourceIds || [];
    restrictedSourceIds = retrieved.restrictedSourceIds || [];
    consentVersions = retrieved.consentVersions || {};
    explanation = retrieved.explanation;
    cacheHit = Boolean(retrieved.cacheHit);
  }

  // Filter out any unreferenced/restricted sources and build structured citations.
  const permittedRefs = rawReferences.filter((ref) =>
    allowedSourceIds.includes(ref.sourceId),
  );
  const usedSourceIds = permittedRefs.map((ref) => ref.sourceId);
  const consentSnapshot = {};
  for (const sid of usedSourceIds) {
    consentSnapshot[sid] = consentVersions[sid] ?? null;
  }

  const evidencePackage = {
    draftAnswer,
    facts,
    references: permittedRefs,
    allowedSourceIds: usedSourceIds,
  };

  const generated = await generateGroundedAnswer({
    question: cleanQuestion,
    intent,
    evidencePackage,
    audience,
    providerAdapter,
  });

  const citations = permittedRefs.map((ref) =>
    formatCitation(ref, facts, consentVersions),
  );

  const accessDecision =
    usedSourceIds.length === 0
      ? "DENIED"
      : restrictedSourceIds.length > 0
        ? "PARTIAL"
        : "ALLOWED";

  const userMessage = await ChatMessage.create({
    sessionId: session.sessionId,
    role: "user",
    content: cleanQuestion,
    metadata: { intent },
  });

  const assistantMessage = await ChatMessage.create({
    sessionId: session.sessionId,
    role: "assistant",
    content: generated.answer,
    sourceReferences: citations,
    sourceIds: usedSourceIds,
    consentSnapshot,
    accessDecision,
    decisionReason: explanation,
    metadata: {
      intent,
      provider: generated.provider,
      generationMode: generated.generationMode,
      usedFallback: generated.usedFallback,
      fallbackReason: generated.fallbackReason,
      cacheHit,
      purposeUsed,
      restrictedSourceCount: restrictedSourceIds.length,
    },
  });

  session.lastMessageAt = assistantMessage.createdAt;
  if (session.title === "New SourceGuard Conversation") {
    session.title = cleanQuestion.slice(0, 80);
  }
  await session.save();

  return {
    sessionId: session.sessionId,
    audience,
    requestingRole: role,
    purpose: purposeUsed,
    intent,
    userMessageId: userMessage._id.toString(),
    messageId: assistantMessage._id.toString(),
    answer: generated.answer,
    sourceReferences: citations,
    allowedSourceIds: usedSourceIds,
    restrictedSourceIds,
    consentVersions: consentSnapshot,
    accessDecision,
    explanation,
    provider: generated.provider,
    generationMode: generated.generationMode,
    usedFallback: generated.usedFallback,
    fallbackReason: generated.fallbackReason,
    cacheHit,
  };
};

export const getSessionMessages = async ({
  sessionId,
  requesterAudience,
  requesterSubjectId,
}) => {
  const session = await ChatSession.findOne({ sessionId }).lean();
  assertSessionAccess(session, requesterAudience, requesterSubjectId);

  const messages = await ChatMessage.find({ sessionId })
    .sort({ createdAt: 1 })
    .lean();

  const evaluatedMessages = [];

  for (const msg of messages) {
    if (msg.role === "user") {
      evaluatedMessages.push({
        id: msg._id.toString(),
        role: msg.role,
        content: msg.content,
        suppressed: false,
        createdAt: msg.createdAt,
      });
      continue;
    }

    const sourceIds = (msg.sourceIds || []).map((id) => id.toString());
    let suppressed = false;
    let suppressionReason = null;

    for (const sourceId of sourceIds) {
      let check;
      try {
        check = await evaluateSourceAccess({
          sourceId,
          audience: session.audience,
          role: session.requestingRole,
          purpose: msg.metadata?.purposeUsed || session.purpose,
          actor: session.subjectId || session.requestingRole,
          recordAudit: false,
        });
      } catch {
        suppressed = true;
        suppressionReason =
          "One or more contributing provenance sources could not be verified (fail-closed).";
        break;
      }

      if (!check.allowed) {
        suppressed = true;
        suppressionReason = `Historical message suppressed: ${check.sourceTitle} is no longer permitted for ${session.audience}.`;
        break;
      }
    }

    if (suppressed) {
      await AuditLog.create({
        eventType: "RETRIEVAL_DENIED",
        actor: session.subjectId || session.requestingRole,
        sourceIds,
        audience: session.audience,
        purpose: msg.metadata?.purposeUsed || session.purpose,
        accessDecision: "DENIED",
        decisionReason: suppressionReason,
        action: `Suppressed stale assistant message in session ${session.sessionId}`,
        timestamp: new Date(),
        metadata: { messageId: msg._id.toString() },
      });

      evaluatedMessages.push({
        id: msg._id.toString(),
        role: msg.role,
        content: SUPPRESSED_TEXT,
        suppressed: true,
        accessDecision: "SUPPRESSED",
        decisionReason: suppressionReason,
        sourceReferences: [],
        createdAt: msg.createdAt,
      });
    } else {
      evaluatedMessages.push({
        id: msg._id.toString(),
        role: msg.role,
        content: msg.content,
        suppressed: false,
        accessDecision: msg.accessDecision,
        decisionReason: msg.decisionReason,
        sourceReferences: msg.sourceReferences || [],
        consentSnapshot: msg.consentSnapshot || {},
        metadata: msg.metadata || {},
        createdAt: msg.createdAt,
      });
    }
  }

  return {
    sessionId: session.sessionId,
    audience: session.audience,
    count: evaluatedMessages.length,
    messages: evaluatedMessages,
  };
};

export const resetSession = async ({
  sessionId,
  requesterAudience,
  requesterSubjectId,
}) => {
  const session = await ChatSession.findOne({ sessionId });
  assertSessionAccess(session, requesterAudience, requesterSubjectId);

  const deleted = await ChatMessage.deleteMany({ sessionId });
  session.lastMessageAt = null;
  session.status = "active";
  await session.save();

  return {
    sessionId: session.sessionId,
    deletedMessageCount: deleted.deletedCount,
    status: session.status,
  };
};

export const deleteSession = async ({
  sessionId,
  requesterAudience,
  requesterSubjectId,
}) => {
  const session = await ChatSession.findOne({ sessionId });
  assertSessionAccess(session, requesterAudience, requesterSubjectId);

  const deletedMessages = await ChatMessage.deleteMany({ sessionId });
  await ChatSession.deleteOne({ sessionId });

  return {
    sessionId,
    deleted: true,
    deletedMessageCount: deletedMessages.deletedCount,
  };
};
