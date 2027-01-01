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
  Consent,
  Source,
} from "../src/models/index.js";
import {
  expireOutdatedEntries,
  generateCacheKey,
  saveCacheEntry,
  validateCacheEntry,
} from "../src/services/cacheService.js";
import { withdrawPublicConsent } from "../src/services/consentService.js";
import { queryArchive } from "../src/services/retrievalService.js";

let server;
let baseUrl;
let interviewAId;
let ferryTimetableId;
let newspaperClippingId;

const QUESTION = "Was there a ferry at six, and why did people carry blue ribbons?";

let visitorCacheId;
let researcherCacheId;
let exhibitCacheId;
let translationCacheId;
let timetableOnlyCacheId;
let newspaperOnlyCacheId;
let chatbotCacheId;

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

describe("SourceGuard AI — Phase 4 Cache Invalidation & Audit Integration", () => {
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

  it("1. caches an authorized public response before withdrawal", async () => {
    const result = await queryArchive({
      query: QUESTION,
      audience: "VISITOR",
      role: "visitor",
      purpose: "view",
      actor: "visitor-1",
    });

    assert.equal(result.allowed, true);
    assert.equal(result.cacheHit, false);
    assert.ok(result.cacheId);
    assert.match(result.answer, /06:00/);
    assert.match(result.answer, /SYNTHETIC SAMPLE TEXT/i);

    visitorCacheId = result.cacheId;
  });

  it("2. returns cached response when consent versions remain valid", async () => {
    const result = await queryArchive({
      query: QUESTION,
      audience: "VISITOR",
      role: "visitor",
      purpose: "view",
      actor: "visitor-1",
    });

    assert.equal(result.allowed, true);
    assert.equal(result.cacheHit, true);
    assert.equal(result.cacheId, visitorCacheId);
    assert.match(result.answer, /06:00/);
  });

  it("creates researcher, exhibit, translation, chatbot, and independent public cache entries", async () => {
    const researcherRes = await queryArchive({
      query: QUESTION,
      audience: "STAFF_RESEARCHER",
      role: "staff_researcher",
      purpose: "research",
      actor: "researcher-1",
    });
    researcherCacheId = researcherRes.cacheId;

    const exhibitEntry = await saveCacheEntry({
      cacheKey: generateCacheKey({
        query: "tour-caption",
        audience: "PUBLIC_EXHIBIT_EDITOR",
        requestingRole: "staff_researcher",
        purpose: "exhibit",
        sourceIds: [interviewAId, ferryTimetableId],
      }),
      query: "tour-caption",
      response: "Old mixed-source tour caption with Lina interview content.",
      audience: "PUBLIC_EXHIBIT_EDITOR",
      requestingRole: "staff_researcher",
      purpose: "exhibit",
      sourceIds: [interviewAId, ferryTimetableId],
      sourceLineage: [
        {
          sourceId: interviewAId,
          sourceSlug: "interview-a",
          sourceTitle: "Interview A",
          path: ["interview-a", "tour-caption"],
          depth: 1,
        },
        {
          sourceId: ferryTimetableId,
          sourceSlug: "ferry-timetable",
          sourceTitle: "Ferry Timetable",
          path: ["ferry-timetable", "tour-caption"],
          depth: 1,
        },
      ],
      consentSnapshot: { [interviewAId]: 1, [ferryTimetableId]: null },
    });
    exhibitCacheId = exhibitEntry._id.toString();

    const translationEntry = await saveCacheEntry({
      cacheKey: generateCacheKey({
        query: "spanish-audio-translation",
        audience: "PUBLIC_EXHIBIT_EDITOR",
        requestingRole: "exhibit_editor",
        purpose: "translate",
        sourceIds: [interviewAId, ferryTimetableId],
      }),
      query: "spanish-audio-translation",
      response: "Traducción antigua con contenido de Lina.",
      audience: "PUBLIC_EXHIBIT_EDITOR",
      requestingRole: "exhibit_editor",
      purpose: "translate",
      sourceIds: [interviewAId, ferryTimetableId],
      consentSnapshot: { [interviewAId]: 1, [ferryTimetableId]: null },
    });
    translationCacheId = translationEntry._id.toString();

    const chatbotEntry = await saveCacheEntry({
      cacheKey: generateCacheKey({
        query: "saved-chatbot-response",
        audience: "VISITOR",
        requestingRole: "visitor",
        purpose: "chatbot_response",
        sourceIds: [interviewAId, ferryTimetableId],
      }),
      query: "saved-chatbot-response",
      response: "Old saved chatbot response containing Lina interview text.",
      audience: "VISITOR",
      requestingRole: "visitor",
      purpose: "chatbot_response",
      sourceIds: [interviewAId, ferryTimetableId],
      consentSnapshot: { [interviewAId]: 1, [ferryTimetableId]: null },
    });
    chatbotCacheId = chatbotEntry._id.toString();

    const timetableEntry = await saveCacheEntry({
      cacheKey: generateCacheKey({
        query: "ferry timetable",
        audience: "VISITOR",
        requestingRole: "visitor",
        purpose: "view",
        sourceIds: [ferryTimetableId],
      }),
      query: "ferry timetable",
      response: "First daily ferry departure: 06:00.",
      audience: "VISITOR",
      requestingRole: "visitor",
      purpose: "view",
      sourceIds: [ferryTimetableId],
      consentSnapshot: { [ferryTimetableId]: null },
    });
    timetableOnlyCacheId = timetableEntry._id.toString();

    const newspaperEntry = await saveCacheEntry({
      cacheKey: generateCacheKey({
        query: "newspaper ribbons",
        audience: "VISITOR",
        requestingRole: "visitor",
        purpose: "view",
        sourceIds: [newspaperClippingId],
      }),
      query: "newspaper ribbons",
      response: "Independent newspaper confirms people carried blue ribbons.",
      audience: "VISITOR",
      requestingRole: "visitor",
      purpose: "view",
      sourceIds: [newspaperClippingId],
      consentSnapshot: { [newspaperClippingId]: null },
    });
    newspaperOnlyCacheId = newspaperEntry._id.toString();

    assert.ok(researcherCacheId);
    assert.ok(exhibitCacheId);
    assert.ok(translationCacheId);
    assert.ok(chatbotCacheId);
    assert.ok(timetableOnlyCacheId);
    assert.ok(newspaperOnlyCacheId);
  });

  it("3-7. withdraws public consent and invalidates all affected public/exhibit/translation/chatbot caches", async () => {
    const withdrawal = await withdrawPublicConsent({
      sourceId: interviewAId,
      subjectId: "lina",
      actor: "lina",
      reason: "Phase 4 withdrawal invalidation verification.",
    });

    assert.equal(withdrawal.versionChanged, true);
    assert.equal(withdrawal.consent.consentVersion, 2);
    assert.ok(withdrawal.invalidatedCacheCount >= 4);

    for (const id of [
      visitorCacheId,
      exhibitCacheId,
      translationCacheId,
      chatbotCacheId,
    ]) {
      const doc = await CachedResponse.findById(id).lean();
      assert.equal(doc.status, "invalidated");
      assert.equal(doc.response, null);
      assert.ok(doc.invalidatedAt);
      assert.ok(doc.invalidationReason);
    }
  });

  it("8. does not return old cached content after withdrawal", async () => {
    const result = await queryArchive({
      query: QUESTION,
      audience: "VISITOR",
      role: "visitor",
      purpose: "view",
      actor: "visitor-1",
    });

    assert.equal(result.cacheHit, false);
    assert.doesNotMatch(result.answer, /older passengers|volunteers|SYNTHETIC SAMPLE TEXT/i);
    assert.match(result.answer, /06:00/);
    assert.match(result.answer, /does not establish why/i);
  });

  it("9. rejects a stale cache entry even if invalidation was missed or recreated manually", async () => {
    const staleKey = generateCacheKey({
      query: QUESTION,
      audience: "VISITOR",
      requestingRole: "visitor",
      purpose: "view",
      sourceIds: [],
    });

    await CachedResponse.findOneAndUpdate(
      { cacheKey: staleKey },
      {
        $set: {
          query: QUESTION,
          normalizedQuery: QUESTION.toLowerCase(),
          response: "STALE LEAKED PRIVATE INTERVIEW TEXT — MUST NEVER BE RETURNED",
          audience: "VISITOR",
          requestingRole: "visitor",
          purpose: "view",
          sourceIds: [interviewAId, ferryTimetableId],
          consentSnapshot: { [interviewAId]: 1, [ferryTimetableId]: null },
          status: "active",
          expiresAt: new Date(Date.now() + 3600 * 1000),
        },
      },
      { upsert: true },
    );

    const result = await queryArchive({
      query: QUESTION,
      audience: "VISITOR",
      role: "visitor",
      purpose: "view",
      actor: "visitor-2",
    });

    assert.equal(result.cacheHit, false);
    assert.doesNotMatch(result.answer, /STALE LEAKED PRIVATE/i);
    assert.match(result.answer, /06:00/);

    const rejectedCount = await AuditLog.countDocuments({
      eventType: "CACHE_REJECTED",
    });
    assert.ok(rejectedCount >= 1);
  });

  it("10-11. preserves independent ferry timetable and newspaper public caches", async () => {
    const timetableDoc = await CachedResponse.findById(timetableOnlyCacheId).lean();
    const newspaperDoc = await CachedResponse.findById(newspaperOnlyCacheId).lean();

    assert.equal(timetableDoc.status, "active");
    assert.ok(timetableDoc.response);
    assert.equal(newspaperDoc.status, "active");
    assert.ok(newspaperDoc.response);

    const timetableCheck = await validateCacheEntry({
      entry: timetableDoc,
      audience: "VISITOR",
      requestingRole: "visitor",
      purpose: "view",
    });
    const newspaperCheck = await validateCacheEntry({
      entry: newspaperDoc,
      audience: "VISITOR",
      requestingRole: "visitor",
      purpose: "view",
    });

    assert.equal(timetableCheck.valid, true);
    assert.equal(newspaperCheck.valid, true);
  });

  it("12. preserves authorized staff researcher cache entry", async () => {
    const doc = await CachedResponse.findById(researcherCacheId).lean();
    assert.equal(doc.status, "active");
    assert.ok(doc.response);

    // Note: live validation detects version bump 1 -> 2, so queryArchive safely refreshes
    // the researcher cache while still permitting authorized access to Interview A.
    const res = await queryArchive({
      query: QUESTION,
      audience: "STAFF_RESEARCHER",
      role: "staff_researcher",
      purpose: "research",
      actor: "researcher-1",
    });
    assert.equal(res.allowed, true);
    assert.match(res.answer, /SYNTHETIC SAMPLE TEXT/i);
  });

  it("13-15. segregates cache keys strictly by audience, role, and purpose", () => {
    const visitorKey = generateCacheKey({
      query: QUESTION,
      audience: "VISITOR",
      requestingRole: "visitor",
      purpose: "view",
    });
    const researcherKey = generateCacheKey({
      query: QUESTION,
      audience: "STAFF_RESEARCHER",
      requestingRole: "staff_researcher",
      purpose: "research",
    });
    const exhibitKey = generateCacheKey({
      query: QUESTION,
      audience: "PUBLIC_EXHIBIT_EDITOR",
      requestingRole: "staff_researcher",
      purpose: "exhibit",
    });
    const translateKey = generateCacheKey({
      query: QUESTION,
      audience: "PUBLIC_EXHIBIT_EDITOR",
      requestingRole: "staff_researcher",
      purpose: "translate",
    });

    const uniqueKeys = new Set([
      visitorKey,
      researcherKey,
      exhibitKey,
      translateKey,
    ]);
    assert.equal(uniqueKeys.size, 4);
  });

  it("16. fails closed when cache entry has missing provenance", async () => {
    const orphan = await saveCacheEntry({
      cacheKey: generateCacheKey({
        query: "orphan-cache-test",
        audience: "VISITOR",
        requestingRole: "visitor",
        purpose: "view",
      }),
      query: "orphan-cache-test",
      response: "Unverified cached text with zero provenance.",
      audience: "VISITOR",
      requestingRole: "visitor",
      purpose: "view",
      sourceIds: [],
      sourceLineage: [],
    });

    const validation = await validateCacheEntry({
      entry: orphan,
      audience: "VISITOR",
      requestingRole: "visitor",
      purpose: "view",
    });

    assert.equal(validation.valid, false);
    assert.match(validation.reason, /missing source provenance/i);

    const reloaded = await CachedResponse.findById(orphan._id).lean();
    assert.equal(reloaded.status, "invalidated");
    assert.equal(reloaded.response, null);
  });

  it("17-18. creates cache audit events without leaking private source text", async () => {
    const res = await fetch(`${baseUrl}/api/audit?limit=100`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.ok(body.count > 0);

    const types = new Set(body.logs.map((l) => l.eventType));
    assert.ok(types.has("CACHE_CREATED"));
    assert.ok(types.has("CACHE_HIT"));
    assert.ok(types.has("CACHE_INVALIDATED"));
    assert.ok(types.has("CACHE_REJECTED"));

    for (const log of body.logs) {
      const serialized = JSON.stringify(log);
      assert.ok(!serialized.includes("older passengers"));
      assert.ok(!serialized.includes("STALE LEAKED PRIVATE"));
    }

    const firstId = body.logs[0].id;
    const oneRes = await fetch(`${baseUrl}/api/audit/${firstId}`);
    const oneBody = await oneRes.json();
    assert.equal(oneRes.status, 200);
    assert.equal(oneBody.log.id, firstId);
  });

  it("19. expires outdated cache entries and hides response content on admin APIs", async () => {
    const expiredEntry = await saveCacheEntry({
      cacheKey: generateCacheKey({
        query: "expired-entry-test",
        audience: "VISITOR",
        requestingRole: "visitor",
        purpose: "view",
        sourceIds: [ferryTimetableId],
      }),
      query: "expired-entry-test",
      response: "Soon-to-expire text.",
      audience: "VISITOR",
      requestingRole: "visitor",
      purpose: "view",
      sourceIds: [ferryTimetableId],
      ttlSeconds: -10,
    });

    const expireResult = await expireOutdatedEntries("test-runner");
    assert.ok(expireResult.expiredCount >= 1);

    const statusRes = await fetch(
      `${baseUrl}/api/cache/${expiredEntry._id}/status`,
    );
    const statusBody = await statusRes.json();
    assert.equal(statusRes.status, 200);
    assert.equal(statusBody.cache.status, "expired");
    assert.equal("response" in statusBody.cache, false);

    const statsRes = await fetch(`${baseUrl}/api/cache/stats`);
    const statsBody = await statsRes.json();
    assert.equal(statsRes.status, 200);
    assert.ok(statsBody.stats.total >= 1);
    assert.ok(statsBody.stats.expired >= 1);
  });
});
