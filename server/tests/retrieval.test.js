import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import mongoose from "mongoose";
import "../src/config/env.js";
import app from "../src/app.js";
import { connectDB } from "../src/config/db.js";
import { seedMuseumArchive } from "../src/data/seed.js";
import { AuditLog, CachedResponse, Consent, DerivedContent, Source } from "../src/models/index.js";
import { withdrawPublicConsent } from "../src/services/consentService.js";
import { evaluateDerivedDocumentAccess } from "../src/services/permissionService.js";

let server;
let baseUrl;
let interviewAId;
let ferryTimetableId;
let newspaperClippingId;

const resetToBaselineArchive = async () => {
  const interviewA = await Source.findOne({ slug: "interview-a" });
  if (interviewA) {
    await Consent.deleteMany({
      sourceId: interviewA._id,
      consentVersion: { $gt: 1 },
    });
    await AuditLog.deleteMany({
      sourceId: interviewA._id,
      eventType: {
        $in: [
          "PUBLIC_CONSENT_WITHDRAWN",
          "STAFF_RESEARCH_RETAINED",
          "PUBLIC_TRANSLATION_WITHDRAWN",
          "CONSENT_ACCESS_CHECKED",
        ],
      },
    });
    interviewA.accessPermissions = {
      publicAccess: true,
      staffResearch: true,
      translationAllowed: true,
      consentRequired: true,
    };
    await interviewA.save();
  }
  await DerivedContent.deleteOne({ slug: "orphan-test-missing-provenance" });
  await CachedResponse.deleteMany({});
  await AuditLog.deleteMany({
    eventType: {
      $in: [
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

describe("SourceGuard AI — Phase 3 Permission-Aware Retrieval Engine", () => {
  before(async () => {
    await connectDB();
    await resetToBaselineArchive();

    const interviewA = await Source.findOne({ slug: "interview-a" }).lean();
    const ferryTimetable = await Source.findOne({ slug: "ferry-timetable" }).lean();
    const newspaperClipping = await Source.findOne({
      slug: "newspaper-clipping",
    }).lean();

    interviewAId = interviewA._id.toString();
    ferryTimetableId = ferryTimetable._id.toString();
    newspaperClippingId = newspaperClipping._id.toString();

    // Withdraw Lina's public permission so retrieval tests run in the post-withdrawal scenario.
    await withdrawPublicConsent({
      sourceId: interviewAId,
      subjectId: "lina",
      actor: "lina",
      reason: "Phase 3 retrieval verification after public consent withdrawal.",
    });

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await resetToBaselineArchive();

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it("1. Visitor retrieves the public ferry timetable", async () => {
    const res = await fetch(
      `${baseUrl}/api/retrieval/source/${ferryTimetableId}?audience=VISITOR&purpose=view`,
    );
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.allowed, true);
    assert.match(body.content, /06:00/);
    assert.deepEqual(body.allowedSourceIds, [ferryTimetableId]);
    assert.deepEqual(body.restrictedSourceIds, []);
  });

  it("2. Visitor cannot retrieve Lina's withdrawn interview", async () => {
    const res = await fetch(
      `${baseUrl}/api/retrieval/source/${interviewAId}?audience=VISITOR&purpose=view`,
    );
    const body = await res.json();

    assert.equal(res.status, 403);
    assert.equal(body.allowed, false);
    assert.equal(body.content, null);
    assert.deepEqual(body.restrictedSourceIds, [interviewAId]);
  });

  it("3. Staff researcher can retrieve Lina's interview", async () => {
    const res = await fetch(
      `${baseUrl}/api/retrieval/source/${interviewAId}?audience=STAFF_RESEARCHER&role=staff_researcher&purpose=research`,
    );
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.allowed, true);
    assert.match(body.content, /blue ribbons/i);
    assert.deepEqual(body.allowedSourceIds, [interviewAId]);
  });

  it("4. Public exhibit editor cannot retrieve the old mixed-source caption", async () => {
    const res = await fetch(
      `${baseUrl}/api/retrieval/document/tour-caption?audience=PUBLIC_EXHIBIT_EDITOR&role=staff_researcher&purpose=exhibit`,
    );
    const body = await res.json();

    assert.equal(res.status, 403);
    assert.equal(body.allowed, false);
    assert.equal(body.content, null);
    assert.ok(body.restrictedSourceIds.includes(interviewAId));
    assert.ok(body.allowedSourceIds.includes(ferryTimetableId));
  });

  it("5. Public exhibit editor can retrieve a newly reconstructed safe caption", async () => {
    const res = await fetch(
      `${baseUrl}/api/retrieval/reconstruct-public-caption`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audience: "PUBLIC_EXHIBIT_EDITOR",
          role: "staff_researcher",
          purpose: "exhibit",
        }),
      },
    );
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.reconstructed, true);
    assert.equal(body.originalDocumentAllowed, false);
    assert.match(body.caption, /06:00/);
    assert.match(body.caption, /blue ribbons/i);
    assert.match(body.caption, /do not establish why/i);
    assert.doesNotMatch(body.caption, /older passengers/i);
    assert.ok(body.restrictedSourceIds.includes(interviewAId));
    assert.ok(body.allowedSourceIds.includes(ferryTimetableId));
    assert.ok(body.allowedSourceIds.includes(newspaperClippingId));
  });

  it("6. Visitor can retrieve the newspaper's confirmation about the ribbons", async () => {
    const res = await fetch(
      `${baseUrl}/api/retrieval/source/${newspaperClippingId}?audience=VISITOR&purpose=view`,
    );
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.allowed, true);
    assert.match(body.content, /blue ribbons/i);
    assert.match(body.content, /does not establish why/i);
    assert.doesNotMatch(body.content, /older passengers/i);
  });

  it("7. Visitor query gets 06:00 ferry + newspaper ribbon fact WITHOUT Lina's private reason", async () => {
    const res = await fetch(`${baseUrl}/api/retrieval/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: "Was there a ferry at six, and why did people carry blue ribbons?",
        audience: "VISITOR",
        role: "visitor",
        purpose: "view",
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.allowed, true);
    assert.equal(
      body.answer,
      "The public timetable confirms a 06:00 ferry departure. An independent newspaper clipping confirms that people carried blue ribbons at the landing, but the available public evidence does not establish why.",
    );
    assert.doesNotMatch(body.answer, /older passengers|volunteers/i);
    assert.ok(body.allowedSourceIds.includes(ferryTimetableId));
    assert.ok(body.allowedSourceIds.includes(newspaperClippingId));
    assert.ok(body.restrictedSourceIds.includes(interviewAId));
    assert.ok(body.restrictedDocuments.some((d) => d.slug === "tour-caption"));
  });

  it("8. Newspaper evidence does not inherit Lina's source lineage", async () => {
    const newspaper = await Source.findById(newspaperClippingId).lean();
    assert.equal(newspaper.isIndependentPublicSource, true);
    assert.equal(newspaper.accessPermissions.consentRequired, false);

    const res = await fetch(`${baseUrl}/api/sources/${newspaperClippingId}/lineage`);
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.provenanceSummary.totalDerivedDocuments, 0);
    assert.equal(body.source.classification, "independent_public_source");
  });

  it("9. Spanish translation is checked against current permissions and reconstructs public-safe output", async () => {
    const res = await fetch(`${baseUrl}/api/retrieval/translate-public`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audience: "PUBLIC_EXHIBIT_EDITOR",
        role: "exhibit_editor",
        targetLanguage: "es",
        documentSlug: "spanish-audio-translation",
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.allowed, false);
    assert.equal(body.originalTranslationAllowed, false);
    assert.equal(body.content, null);
    assert.equal(body.reconstructed, true);
    assert.match(body.translatedContent, /06:00/);
    assert.match(body.translatedContent, /cintas azules/i);
    assert.doesNotMatch(body.translatedContent, /mayores/i);
    assert.ok(body.restrictedSourceIds.includes(interviewAId));
  });

  it("10. Missing provenance fails closed", async () => {
    // Insert a document directly via collection to bypass schema validators and simulate corrupt/missing provenance.
    const rawResult = await DerivedContent.collection.insertOne({
      slug: "orphan-test-missing-provenance",
      title: "Orphan Document",
      documentType: "summary",
      content: "Unverified content with no source lineage.",
      parentDocumentIds: [],
      sourceIds: [],
      sourceLineage: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const evalResult = await evaluateDerivedDocumentAccess({
      documentIdOrSlug: rawResult.insertedId.toString(),
      audience: "VISITOR",
      role: "visitor",
      purpose: "view",
    });

    assert.equal(evalResult.allowed, false);
    assert.equal(evalResult.content, null);
    assert.match(evalResult.reason, /missing or invalid source provenance/i);
  });

  it("11. Source references are returned for permitted facts", async () => {
    const res = await fetch(`${baseUrl}/api/retrieval/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: "Was there a ferry at six, and why did people carry blue ribbons?",
        audience: "VISITOR",
        purpose: "view",
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.facts.length, 2);
    assert.equal(body.references.length, 2);

    const refSlugs = body.references.map((r) => r.slug).sort();
    assert.deepEqual(refSlugs, ["ferry-timetable", "newspaper-clipping"]);
  });

  it("12. Staff researcher query CAN answer why using authorized Interview A", async () => {
    const res = await fetch(`${baseUrl}/api/retrieval/query`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: "Was there a ferry at six, and why did people carry blue ribbons?",
        audience: "STAFF_RESEARCHER",
        role: "staff_researcher",
        purpose: "research",
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.ok(body.allowedSourceIds.includes(interviewAId));
    assert.match(body.answer, /06:00/);
    assert.match(body.answer, /SYNTHETIC SAMPLE TEXT/i);
  });
});
