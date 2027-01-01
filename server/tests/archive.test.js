import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import mongoose from "mongoose";
import "../src/config/env.js";
import app from "../src/app.js";
import { connectDB } from "../src/config/db.js";
import { seedMuseumArchive } from "../src/data/seed.js";
import { AuditLog, Consent, DerivedContent, Source } from "../src/models/index.js";

let server;
let baseUrl;
let interviewAId;
let ferryTimetableId;

describe("SourceGuard AI — Phase 1 Backend & Museum Archive", () => {
  before(async () => {
    await connectDB();

    // Run seed twice upfront to verify idempotency and populate baseline records.
    await seedMuseumArchive();
    await seedMuseumArchive();

    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    const interviewA = await Source.findOne({ slug: "interview-a" }).lean();
    const ferryTimetable = await Source.findOne({ slug: "ferry-timetable" }).lean();
    interviewAId = interviewA._id.toString();
    ferryTimetableId = ferryTimetable._id.toString();
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it("1. connects to MongoDB Atlas database 'sourceguard'", () => {
    assert.equal(mongoose.connection.readyState, 1);
    assert.equal(mongoose.connection.name, "sourceguard");
  });

  it("2. saves Interview A, Ferry Timetable, and Independent Newspaper Clipping source records", async () => {
    const sources = await Source.find().lean();
    assert.equal(sources.length, 3);

    const interviewA = sources.find((s) => s.slug === "interview-a");
    const timetable = sources.find((s) => s.slug === "ferry-timetable");
    const newspaper = sources.find((s) => s.slug === "newspaper-clipping");

    assert.ok(interviewA);
    assert.equal(interviewA.title, "Interview A");
    assert.equal(interviewA.owner, "Lina");
    assert.equal(interviewA.sourceType, "original_interview");
    assert.equal(interviewA.isIndependentPublicSource, false);
    assert.match(interviewA.content, /old ferry landing/i);
    assert.match(interviewA.content, /blue ribbons/i);
    assert.match(interviewA.content, /SYNTHETIC SAMPLE TEXT/i);

    assert.ok(timetable);
    assert.equal(timetable.title, "Ferry Timetable");
    assert.equal(timetable.sourceType, "public_record");
    assert.match(timetable.content, /06:00/);

    assert.ok(newspaper);
    assert.equal(newspaper.title, "Independent Newspaper Clipping");
    assert.equal(newspaper.sourceType, "public_record");
    assert.equal(newspaper.isIndependentPublicSource, true);
    assert.match(newspaper.content, /blue ribbons/i);
  });

  it("3. preserves original source IDs on all four derived documents", async () => {
    const derived = await DerivedContent.find().lean();
    assert.equal(derived.length, 4);

    const bySlug = new Map(derived.map((d) => [d.slug, d]));

    const transcript = bySlug.get("interview-transcript");
    const caption = bySlug.get("tour-caption");
    const translation = bySlug.get("spanish-audio-translation");
    const chatbot = bySlug.get("saved-chatbot-response");

    assert.deepEqual(
      transcript.sourceIds.map(String),
      [interviewAId],
    );

    for (const doc of [caption, translation, chatbot]) {
      const ids = doc.sourceIds.map(String).sort();
      assert.deepEqual(ids, [interviewAId, ferryTimetableId].sort());
    }
  });

  it("4. maintains multi-level source lineage through Tour Caption", async () => {
    const translation = await DerivedContent.findOne({
      slug: "spanish-audio-translation",
    }).lean();
    const chatbot = await DerivedContent.findOne({
      slug: "saved-chatbot-response",
    }).lean();

    const translationInterviewLineage = translation.sourceLineage.find(
      (entry) => entry.sourceSlug === "interview-a",
    );
    const translationTimetableLineage = translation.sourceLineage.find(
      (entry) => entry.sourceSlug === "ferry-timetable",
    );

    assert.ok(translationInterviewLineage);
    assert.equal(translationInterviewLineage.depth, 2);
    assert.deepEqual(translationInterviewLineage.path, [
      "interview-a",
      "tour-caption",
      "spanish-audio-translation",
    ]);

    assert.ok(translationTimetableLineage);
    assert.equal(translationTimetableLineage.depth, 2);
    assert.deepEqual(translationTimetableLineage.path, [
      "ferry-timetable",
      "tour-caption",
      "spanish-audio-translation",
    ]);

    const chatbotInterviewLineage = chatbot.sourceLineage.find(
      (entry) => entry.sourceSlug === "interview-a",
    );
    assert.ok(chatbotInterviewLineage);
    assert.equal(chatbotInterviewLineage.depth, 2);
    assert.deepEqual(chatbotInterviewLineage.path, [
      "interview-a",
      "tour-caption",
      "saved-chatbot-response",
    ]);
  });

  it("5. keeps Ferry Timetable as an independent public source", async () => {
    const timetable = await Source.findOne({ slug: "ferry-timetable" }).lean();
    assert.equal(timetable.isIndependentPublicSource, true);
    assert.equal(timetable.accessPermissions.consentRequired, false);
    assert.equal(timetable.accessPermissions.publicAccess, true);

    const transcript = await DerivedContent.findOne({
      slug: "interview-transcript",
    }).lean();
    assert.ok(!transcript.sourceIds.map(String).includes(ferryTimetableId));
  });

  it("6. creates Lina's initial active consent record (version 1)", async () => {
    const consents = await Consent.find({ subjectId: "lina" }).lean();
    assert.equal(consents.length, 1);

    const consent = consents[0];
    assert.equal(consent.sourceId.toString(), interviewAId);
    assert.equal(consent.publicUse, true);
    assert.equal(consent.staffResearchUse, true);
    assert.equal(consent.publicTranslation, true);
    assert.equal(consent.consentVersion, 1);
    assert.equal(consent.status, "active");
    assert.equal(consent.withdrawnAt, null);
  });

  it("7. stays idempotent when seed runs multiple times", async () => {
    await seedMuseumArchive();

    const [sourceCount, derivedCount, consentCount, seedAuditCount] =
      await Promise.all([
        Source.countDocuments(),
        DerivedContent.countDocuments(),
        Consent.countDocuments(),
        AuditLog.countDocuments({ eventKey: /^seed:/ }),
      ]);

    assert.equal(sourceCount, 3);
    assert.equal(derivedCount, 4);
    assert.equal(consentCount, 1);
    assert.equal(seedAuditCount, 2);
  });

  it("8. serves GET /api/health with connected MongoDB status", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.status, "ok");
    assert.equal(body.database, "connected");
    assert.equal(body.dbName, "sourceguard");
  });

  it("9. serves GET /api/sources with both root sources", async () => {
    const res = await fetch(`${baseUrl}/api/sources`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.status, "ok");
    assert.equal(body.count, 3);

    const interview = body.sources.find((s) => s.slug === "interview-a");
    const timetable = body.sources.find((s) => s.slug === "ferry-timetable");

    assert.equal(interview.classification, "original_source");
    assert.equal(interview.derivedDocumentCount, 4);
    assert.equal(timetable.classification, "independent_public_source");
    assert.equal(timetable.derivedDocumentCount, 3);
  });

  it("10. serves GET /api/sources/:id and validates invalid or missing IDs", async () => {
    const okRes = await fetch(`${baseUrl}/api/sources/${interviewAId}`);
    const okBody = await okRes.json();
    assert.equal(okRes.status, 200);
    assert.equal(okBody.source.slug, "interview-a");
    assert.equal(okBody.consent.status, "active");

    const invalidRes = await fetch(`${baseUrl}/api/sources/not-an-objectid`);
    const invalidBody = await invalidRes.json();
    assert.equal(invalidRes.status, 400);
    assert.equal(invalidBody.code, "INVALID_SOURCE_ID");

    const missingId = new mongoose.Types.ObjectId().toString();
    const missingRes = await fetch(`${baseUrl}/api/sources/${missingId}`);
    const missingBody = await missingRes.json();
    assert.equal(missingRes.status, 404);
    assert.equal(missingBody.code, "SOURCE_NOT_FOUND");
  });

  it("11. serves GET /api/sources/:id/lineage with full nested provenance tree", async () => {
    const res = await fetch(`${baseUrl}/api/sources/${interviewAId}/lineage`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.provenanceSummary.totalDerivedDocuments, 4);
    assert.equal(body.provenanceSummary.directChildrenCount, 2);
    assert.equal(body.provenanceSummary.maxDepth, 2);
    assert.equal(body.provenanceSummary.independentSourceCount, 1);

    const captionNode = body.lineageTree.find((n) => n.slug === "tour-caption");
    assert.ok(captionNode);
    const childSlugs = captionNode.children.map((c) => c.slug).sort();
    assert.deepEqual(childSlugs, [
      "saved-chatbot-response",
      "spanish-audio-translation",
    ]);
  });

  it("12. serves GET /api/archive/stats distinguishing original, independent, and derived records", async () => {
    const res = await fetch(`${baseUrl}/api/archive/stats`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.status, "ok");
    assert.equal(body.stats.totalSources, 3);
    assert.equal(body.stats.originalSources, 1);
    assert.equal(body.stats.independentPublicSources, 2);
    assert.equal(body.stats.totalDerivedDocuments, 4);
    assert.equal(body.stats.totalArchiveRecords, 7);
    assert.equal(body.stats.activeConsents, 1);
    assert.equal(body.stats.derivedByType.transcript, 1);
    assert.equal(body.stats.derivedByType.tour_caption, 1);
    assert.equal(body.stats.derivedByType.translation, 1);
    assert.equal(body.stats.derivedByType.chatbot_response, 1);
  });
});
