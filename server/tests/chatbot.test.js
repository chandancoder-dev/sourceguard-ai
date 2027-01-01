import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import mongoose from "mongoose";
import "../src/config/env.js";
import app from "../src/app.js";
import { connectDB } from "../src/config/db.js";
import { seedMuseumArchive } from "../src/data/seed.js";
import {
  AuditLog,
  CachedResponse,
  ChatMessage,
  ChatSession,
  Consent,
  Source,
} from "../src/models/index.js";
import { sendMessage } from "../src/services/chatbotService.js";
import { withdrawPublicConsent } from "../src/services/consentService.js";
import { createGroqProvider } from "../src/services/providerAdapter.js";

let server;
let baseUrl;
let interviewAId;
let ferryTimetableId;
let newspaperClippingId;

let visitorSessionId;
let researcherSessionId;
let editorSessionId;

const resetToCleanState = async () => {
  const interviewA = await Source.findOne({ slug: "interview-a" });
  if (interviewA) {
    await Consent.deleteMany({
      sourceId: interviewA._id,
      consentVersion: { $gt: 1 },
    });
    interviewA.accessPermissions = {
      publicAccess: true,
      staffResearch: true,
      translationAllowed: true,
      consentRequired: true,
    };
    await interviewA.save();
  }

  await ChatMessage.deleteMany({});
  await ChatSession.deleteMany({});
  await CachedResponse.deleteMany({});
  await AuditLog.deleteMany({
    eventType: {
      $in: [
        "PUBLIC_CONSENT_WITHDRAWN",
        "STAFF_RESEARCH_RETAINED",
        "PUBLIC_TRANSLATION_WITHDRAWN",
        "CONSENT_ACCESS_CHECKED",
        "CACHE_CREATED",
        "CACHE_HIT",
        "CACHE_REJECTED",
        "CACHE_INVALIDATED",
        "CACHE_EXPIRED",
        "RETRIEVAL_ALLOWED",
        "RETRIEVAL_DENIED",
      ],
    },
  });

  await seedMuseumArchive();
};

describe("SourceGuard AI — Phase 5 AI Chatbot & Conversational QA API", () => {
  before(async () => {
    await connectDB();
    await resetToCleanState();

    const [interviewA, ferryTimetable, newspaperClipping] = await Promise.all([
      Source.findOne({ slug: "interview-a" }).lean(),
      Source.findOne({ slug: "ferry-timetable" }).lean(),
      Source.findOne({ slug: "newspaper-clipping" }).lean(),
    ]);

    interviewAId = interviewA._id.toString();
    ferryTimetableId = ferryTimetable._id.toString();
    newspaperClippingId = newspaperClipping._id.toString();

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await resetToCleanState();

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it("1. creates a VISITOR chat session", async () => {
    const res = await fetch(`${baseUrl}/api/chat/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audience: "VISITOR",
        requestingRole: "visitor",
        purpose: "view",
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 201);
    assert.equal(body.session.audience, "VISITOR");
    assert.equal(body.session.status, "active");
    visitorSessionId = body.session.sessionId;
  });

  it("2. creates a STAFF_RESEARCHER chat session", async () => {
    const res = await fetch(`${baseUrl}/api/chat/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audience: "STAFF_RESEARCHER",
        requestingRole: "staff_researcher",
        purpose: "research",
        subjectId: "researcher-1",
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 201);
    assert.equal(body.session.audience, "STAFF_RESEARCHER");
    researcherSessionId = body.session.sessionId;
  });

  it("creates a PUBLIC_EXHIBIT_EDITOR chat session", async () => {
    const res = await fetch(`${baseUrl}/api/chat/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audience: "PUBLIC_EXHIBIT_EDITOR",
        requestingRole: "staff_researcher",
        purpose: "exhibit",
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 201);
    assert.equal(body.session.audience, "PUBLIC_EXHIBIT_EDITOR");
    assert.equal(body.session.requestingRole, "staff_researcher");
    editorSessionId = body.session.sessionId;
  });

  it("3. rejects invalid audience values", async () => {
    const res = await fetch(`${baseUrl}/api/chat/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audience: "SUPER_ADMIN_BYPASS",
        purpose: "view",
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 400);
    assert.equal(body.code, "INVALID_AUDIENCE");
  });

  it("records a pre-withdrawal visitor answer then withdraws Lina's public consent", async () => {
    const preRes = await fetch(
      `${baseUrl}/api/chat/sessions/${visitorSessionId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-demo-audience": "VISITOR",
        },
        body: JSON.stringify({
          question:
            "Was there a ferry at six, and why did people carry blue ribbons?",
        }),
      },
    );
    const preBody = await preRes.json();
    assert.equal(preRes.status, 200);
    assert.equal(preBody.consentVersions[interviewAId], 1);

    await withdrawPublicConsent({
      sourceId: interviewAId,
      subjectId: "lina",
      actor: "lina",
      reason: "Phase 5 withdrawal during active conversation test.",
    });
  });

  it("4-5, 10, 12. Scenario A: visitor gets 06:00 ferry + newspaper ribbon fact WITHOUT Lina's reason, using deterministic fallback", async () => {
    const res = await fetch(
      `${baseUrl}/api/chat/sessions/${visitorSessionId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-demo-audience": "VISITOR",
        },
        body: JSON.stringify({
          question:
            "Was there a ferry at six, and why did people carry blue ribbons?",
        }),
      },
    );
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(
      body.answer,
      "The public timetable confirms a 06:00 ferry departure. An independent newspaper clipping confirms that people carried blue ribbons at the landing, but the available public evidence does not establish why.",
    );
    assert.doesNotMatch(body.answer, /older passengers|volunteers|SYNTHETIC/i);
    assert.equal(body.usedFallback, true);
    assert.equal(body.generationMode, "rule_based_fallback");
    assert.ok(body.restrictedSourceIds.includes(interviewAId));

    const refSlugs = body.sourceReferences.map((r) => r.slug).sort();
    assert.deepEqual(refSlugs, ["ferry-timetable", "newspaper-clipping"]);
  });

  it("6. Scenario B: staff researcher retrieves Lina's authorized interview information", async () => {
    const res = await fetch(
      `${baseUrl}/api/chat/sessions/${researcherSessionId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-demo-audience": "STAFF_RESEARCHER",
          "x-demo-subject": "researcher-1",
        },
        body: JSON.stringify({
          question: "What did Lina's interview mention about the blue ribbons?",
        }),
      },
    );
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.ok(body.allowedSourceIds.includes(interviewAId));
    assert.equal(body.consentVersions[interviewAId], 2);
    assert.match(body.answer, /blue ribbons/i);
    assert.ok(body.sourceReferences.some((r) => r.slug === "interview-a"));
  });

  it("7. Scenario C: public exhibit editor receives a fresh public-safe Spanish caption", async () => {
    const res = await fetch(
      `${baseUrl}/api/chat/sessions/${editorSessionId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-demo-audience": "PUBLIC_EXHIBIT_EDITOR",
        },
        body: JSON.stringify({
          question: "Prepare a Spanish caption for our public exhibition.",
        }),
      },
    );
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.intent, "spanish_exhibit_caption");
    assert.match(body.answer, /06:00/);
    assert.match(body.answer, /cintas azules/i);
    assert.doesNotMatch(body.answer, /mayores/i);
    assert.ok(body.restrictedSourceIds.includes(interviewAId));
  });

  it("8-9. Scenario D: newspaper evidence cited & unsupported facts not invented", async () => {
    const res = await fetch(
      `${baseUrl}/api/chat/sessions/${visitorSessionId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-demo-audience": "VISITOR",
        },
        body: JSON.stringify({
          question: "What do we know about the blue ribbons?",
        }),
      },
    );
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.match(body.answer, /blue ribbons/i);
    assert.doesNotMatch(body.answer, /older passengers|volunteers/i);
    assert.ok(body.sourceReferences.some((r) => r.slug === "newspaper-clipping"));
    assert.ok(!body.sourceReferences.some((r) => r.slug === "interview-a"));
  });

  it("11 & 13. restricted sources never reach provider adapter and provider failure triggers deterministic fallback", async () => {
    let receivedSourceIds = [];

    const inspectingProvider = {
      name: "failing-test-llm",
      async generate({ authorizedEvidence }) {
        receivedSourceIds = authorizedEvidence.allowedSourceIds;
        throw new Error("Simulated LLM timeout");
      },
    };

    const result = await sendMessage({
      sessionId: visitorSessionId,
      question:
        "Was there a ferry at six, and why did people carry blue ribbons?",
      requesterAudience: "VISITOR",
      providerAdapter: inspectingProvider,
    });

    assert.ok(!receivedSourceIds.includes(interviewAId));
    assert.ok(receivedSourceIds.includes(ferryTimetableId));
    assert.ok(receivedSourceIds.includes(newspaperClippingId));
    assert.equal(result.usedFallback, true);
    assert.match(result.fallbackReason, /Simulated LLM timeout/);
    assert.match(result.answer, /06:00/);
  });

  it("preserves backend citations and policy decisions with a successful provider", async () => {
    let submittedEvidence;
    const result = await sendMessage({
      sessionId: visitorSessionId,
      question:
        "Was there a ferry at six, and why did people carry blue ribbons?",
      requesterAudience: "VISITOR",
      providerAdapter: createGroqProvider({
        apiKey: "test-groq-key",
        model: "openai/gpt-oss-120b",
        client: {
          chat: {
            completions: {
              async create({ messages }) {
                submittedEvidence = JSON.parse(messages[1].content).authorizedEvidence;
                return {
                  choices: [
                    {
                      message: {
                        content:
                          "The public timetable supports a 06:00 departure, and an independent newspaper reports blue ribbons.",
                      },
                    },
                  ],
                };
              },
            },
          },
        },
      }),
    });

    assert.equal(result.provider, "groq");
    assert.equal(result.accessDecision, "PARTIAL");
    assert.ok(result.allowedSourceIds.includes(ferryTimetableId));
    assert.ok(result.allowedSourceIds.includes(newspaperClippingId));
    assert.ok(!result.allowedSourceIds.includes(interviewAId));
    assert.ok(result.restrictedSourceIds.includes(interviewAId));
    assert.deepEqual(
      result.sourceReferences.map((reference) => reference.sourceId).sort(),
      result.allowedSourceIds.slice().sort(),
    );
    assert.ok(
      !result.sourceReferences.some(
        (reference) => reference.slug === "interview-a",
      ),
    );
    assert.ok(!submittedEvidence.allowedSourceIds.includes(interviewAId));
    assert.deepEqual(
      submittedEvidence.allowedSourceIds.slice().sort(),
      result.allowedSourceIds.slice().sort(),
    );
  });

  it("15. Scenario E: stale restricted assistant message is suppressed when loading visitor history", async () => {
    const res = await fetch(
      `${baseUrl}/api/chat/sessions/${visitorSessionId}/messages`,
      {
        headers: { "x-demo-audience": "VISITOR" },
      },
    );
    const body = await res.json();

    assert.equal(res.status, 200);
    const suppressedMessages = body.messages.filter((m) => m.suppressed);
    assert.ok(suppressedMessages.length >= 1);
    assert.match(suppressedMessages[0].content, /Message suppressed/i);
    assert.deepEqual(suppressedMessages[0].sourceReferences, []);
  });

  it("16. audience-separated sessions cannot leak history across audiences", async () => {
    const res = await fetch(
      `${baseUrl}/api/chat/sessions/${researcherSessionId}/messages`,
      {
        headers: { "x-demo-audience": "VISITOR" },
      },
    );
    const body = await res.json();

    assert.equal(res.status, 403);
    assert.equal(body.code, "AUDIENCE_MISMATCH");
  });

  it("17-18. reset clears messages without deleting archive/consent; delete removes session", async () => {
    const resetRes = await fetch(
      `${baseUrl}/api/chat/sessions/${editorSessionId}/reset`,
      {
        method: "POST",
        headers: { "x-demo-audience": "PUBLIC_EXHIBIT_EDITOR" },
      },
    );
    const resetBody = await resetRes.json();
    assert.equal(resetRes.status, 200);
    assert.ok(resetBody.deletedMessageCount >= 2);

    const [sourceCount, consentCount] = await Promise.all([
      Source.countDocuments(),
      Consent.countDocuments(),
    ]);
    assert.equal(sourceCount, 3);
    assert.ok(consentCount >= 2);

    const delRes = await fetch(
      `${baseUrl}/api/chat/sessions/${editorSessionId}`,
      {
        method: "DELETE",
        headers: { "x-demo-audience": "PUBLIC_EXHIBIT_EDITOR" },
      },
    );
    const delBody = await delRes.json();
    assert.equal(delRes.status, 200);
    assert.equal(delBody.deleted, true);

    const missingRes = await fetch(
      `${baseUrl}/api/chat/sessions/${editorSessionId}`,
    );
    assert.equal(missingRes.status, 404);
  });
});
