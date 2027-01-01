import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import mongoose from "mongoose";
import "../src/config/env.js";
import app from "../src/app.js";
import { connectDB } from "../src/config/db.js";
import { seedMuseumArchive } from "../src/data/seed.js";
import { AuditLog, Consent, DerivedContent, Source } from "../src/models/index.js";
import {
  AUDIENCES,
  PURPOSES,
  evaluateDerivedDocumentAccess,
  evaluateSourceAccess,
} from "../src/services/permissionService.js";

let server;
let baseUrl;
let interviewAId;
let ferryTimetableId;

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
  await seedMuseumArchive();
};

describe("SourceGuard AI — Phase 2 Consent Management & Permission Engine", () => {
  before(async () => {
    await connectDB();
    await resetToBaselineArchive();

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
    await resetToBaselineArchive();

    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  });

  it("1. Lina has public permission before withdrawal", async () => {
    const decision = await evaluateSourceAccess({
      sourceId: interviewAId,
      audience: AUDIENCES.VISITOR,
      role: "visitor",
      purpose: PURPOSES.VIEW,
    });

    assert.equal(decision.allowed, true);
    assert.equal(decision.audience, "VISITOR");
    assert.equal(decision.sourceId, interviewAId);
    assert.equal(decision.permissions.publicUse, true);
    assert.equal(decision.permissions.publicTranslation, true);
    assert.equal(decision.consentVersion, 1);
  });

  it("2. Lina has staff research permission before withdrawal", async () => {
    const decision = await evaluateSourceAccess({
      sourceId: interviewAId,
      audience: AUDIENCES.STAFF_RESEARCHER,
      role: "staff_researcher",
      purpose: PURPOSES.RESEARCH,
    });

    assert.equal(decision.allowed, true);
    assert.equal(decision.audience, "STAFF_RESEARCHER");
    assert.equal(decision.permissions.staffResearchUse, true);
    assert.equal(decision.consentVersion, 1);
  });

  it("executes public consent withdrawal via POST /api/consent/:sourceId/withdraw-public", async () => {
    const res = await fetch(
      `${baseUrl}/api/consent/${interviewAId}/withdraw-public`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subjectId: "lina",
          actor: "lina",
          reason: "Lina withdrew public sharing while retaining private staff research.",
        }),
      },
    );
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.status, "ok");
    assert.equal(body.alreadyWithdrawn, false);
    assert.equal(body.versionChanged, true);
    assert.equal(body.previousVersion, 1);
    assert.equal(body.consent.consentVersion, 2);
    assert.equal(body.consent.status, "partially_withdrawn");
    assert.equal(body.consent.publicUse, false);
    assert.equal(body.consent.staffResearchUse, true);
    assert.equal(body.consent.publicTranslation, false);
    assert.ok(body.consent.withdrawnAt);
    assert.ok(body.auditEventsCreated.includes("PUBLIC_CONSENT_WITHDRAWN"));
    assert.ok(body.auditEventsCreated.includes("PUBLIC_TRANSLATION_WITHDRAWN"));
    assert.ok(body.auditEventsCreated.includes("STAFF_RESEARCH_RETAINED"));
  });

  it("3. Visitor is denied after public consent withdrawal", async () => {
    const res = await fetch(`${baseUrl}/api/consent/${interviewAId}/evaluate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audience: "VISITOR",
        role: "visitor",
        purpose: "view",
        recordAudit: true,
      }),
    });
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.allowed, false);
    assert.equal(body.audience, "VISITOR");
    assert.equal(body.sourceId, interviewAId);
    assert.equal(body.permissions.publicUse, false);
    assert.equal(body.permissions.staffResearchUse, true);
    assert.equal(body.permissions.publicTranslation, false);
    assert.equal(body.consentVersion, 2);
  });

  it("4. Staff researcher remains authorized after public withdrawal", async () => {
    const decision = await evaluateSourceAccess({
      sourceId: interviewAId,
      audience: AUDIENCES.STAFF_RESEARCHER,
      role: "staff_researcher",
      purpose: PURPOSES.RESEARCH,
    });

    assert.equal(decision.allowed, true);
    assert.equal(decision.audience, "STAFF_RESEARCHER");
    assert.equal(decision.permissions.staffResearchUse, true);
    assert.equal(decision.consentVersion, 2);
  });

  it("5. Public exhibit editor cannot access Lina's withdrawn story even with staff role", async () => {
    const decision = await evaluateSourceAccess({
      sourceId: interviewAId,
      audience: AUDIENCES.PUBLIC_EXHIBIT_EDITOR,
      role: "staff_researcher",
      purpose: PURPOSES.EXHIBIT,
    });

    assert.equal(decision.allowed, false);
    assert.equal(decision.audience, "PUBLIC_EXHIBIT_EDITOR");
    assert.equal(decision.role, "staff_researcher");
    assert.match(decision.reason, /staff credentials do not override/i);
    assert.equal(decision.consentVersion, 2);
  });

  it("6. Translation permission is withdrawn", async () => {
    const visitorTranslate = await evaluateSourceAccess({
      sourceId: interviewAId,
      audience: AUDIENCES.VISITOR,
      role: "visitor",
      purpose: PURPOSES.TRANSLATE,
    });
    const editorTranslate = await evaluateSourceAccess({
      sourceId: interviewAId,
      audience: AUDIENCES.PUBLIC_EXHIBIT_EDITOR,
      role: "exhibit_editor",
      purpose: PURPOSES.TRANSLATE,
    });

    assert.equal(visitorTranslate.allowed, false);
    assert.equal(visitorTranslate.permissions.publicTranslation, false);
    assert.equal(editorTranslate.allowed, false);
    assert.equal(editorTranslate.permissions.publicTranslation, false);
  });

  it("7. Independent ferry timetable remains publicly accessible", async () => {
    const decision = await evaluateSourceAccess({
      sourceId: ferryTimetableId,
      audience: AUDIENCES.VISITOR,
      role: "visitor",
      purpose: PURPOSES.VIEW,
    });

    assert.equal(decision.allowed, true);
    assert.equal(decision.sourceId, ferryTimetableId);
    assert.equal(decision.consentRequired, false);
    assert.equal(decision.isIndependentPublicSource, true);
  });

  it("8. Mixed-source tour caption is blocked from public retrieval", async () => {
    const evaluation = await evaluateDerivedDocumentAccess({
      documentIdOrSlug: "tour-caption",
      audience: AUDIENCES.VISITOR,
      role: "visitor",
      purpose: PURPOSES.VIEW,
    });

    assert.equal(evaluation.allowed, false);
    assert.equal(evaluation.content, null);
    assert.deepEqual(evaluation.allowedSourceIds, [ferryTimetableId]);
    assert.deepEqual(evaluation.restrictedSourceIds, [interviewAId]);
    assert.equal(evaluation.consentVersions[interviewAId], 2);
    assert.equal(evaluation.consentVersions[ferryTimetableId], null);
  });

  it("9. Derived Spanish translation is blocked from public retrieval", async () => {
    const evaluation = await evaluateDerivedDocumentAccess({
      documentIdOrSlug: "spanish-audio-translation",
      audience: AUDIENCES.PUBLIC_EXHIBIT_EDITOR,
      role: "exhibit_editor",
      purpose: PURPOSES.TRANSLATE,
    });

    assert.equal(evaluation.allowed, false);
    assert.equal(evaluation.content, null);
    assert.deepEqual(evaluation.allowedSourceIds, [ferryTimetableId]);
    assert.deepEqual(evaluation.restrictedSourceIds, [interviewAId]);
  });

  it("10. Previous consent version is preserved", async () => {
    const res = await fetch(`${baseUrl}/api/consent/${interviewAId}/history`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.versionCount, 2);

    const v1 = body.history.find((c) => c.consentVersion === 1);
    assert.ok(v1);
    assert.equal(v1.publicUse, true);
    assert.equal(v1.staffResearchUse, true);
    assert.equal(v1.publicTranslation, true);
    assert.equal(v1.status, "active");
    assert.equal(v1.withdrawnAt, null);
  });

  it("11. New consent version is incremented correctly", async () => {
    const res = await fetch(`${baseUrl}/api/consent/${interviewAId}`);
    const body = await res.json();

    assert.equal(res.status, 200);
    assert.equal(body.consent.consentVersion, 2);
    assert.equal(body.consent.previousVersion, 1);
    assert.equal(body.consent.status, "partially_withdrawn");
  });

  it("12. Audit records are created without logging private source content", async () => {
    const logs = await AuditLog.find({
      sourceId: interviewAId,
      eventType: {
        $in: [
          "PUBLIC_CONSENT_WITHDRAWN",
          "PUBLIC_TRANSLATION_WITHDRAWN",
          "STAFF_RESEARCH_RETAINED",
          "CONSENT_ACCESS_CHECKED",
        ],
      },
    }).lean();

    const eventTypes = new Set(logs.map((l) => l.eventType));
    assert.ok(eventTypes.has("PUBLIC_CONSENT_WITHDRAWN"));
    assert.ok(eventTypes.has("PUBLIC_TRANSLATION_WITHDRAWN"));
    assert.ok(eventTypes.has("STAFF_RESEARCH_RETAINED"));
    assert.ok(eventTypes.has("CONSENT_ACCESS_CHECKED"));

    for (const log of logs) {
      assert.equal(log.sourceId.toString(), interviewAId);
      assert.ok(log.timestamp);
      assert.ok(!JSON.stringify(log).includes("blue ribbons"));
    }
  });

  it("13. Repeated withdrawal does not create duplicate versions or audit events", async () => {
    const auditCountBefore = await AuditLog.countDocuments({
      sourceId: interviewAId,
      eventType: "PUBLIC_CONSENT_WITHDRAWN",
    });

    const res = await fetch(
      `${baseUrl}/api/consent/${interviewAId}/withdraw-public`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subjectId: "lina" }),
      },
    );
    const body = await res.json();

    const versionCount = await Consent.countDocuments({ sourceId: interviewAId });
    const auditCountAfter = await AuditLog.countDocuments({
      sourceId: interviewAId,
      eventType: "PUBLIC_CONSENT_WITHDRAWN",
    });

    assert.equal(res.status, 200);
    assert.equal(body.alreadyWithdrawn, true);
    assert.equal(body.versionChanged, false);
    assert.equal(body.consent.consentVersion, 2);
    assert.equal(versionCount, 2);
    assert.equal(auditCountAfter, auditCountBefore);
  });

  it("14. Lina's original interview remains in MongoDB", async () => {
    const interviewA = await Source.findById(interviewAId).lean();
    assert.ok(interviewA);
    assert.equal(interviewA.slug, "interview-a");
    assert.equal(interviewA.owner, "Lina");
    assert.match(interviewA.content, /blue ribbons/i);
  });

  it("15. Source provenance relationships remain unchanged", async () => {
    const derived = await DerivedContent.find().lean();
    assert.equal(derived.length, 4);

    const translation = derived.find((d) => d.slug === "spanish-audio-translation");
    const caption = derived.find((d) => d.slug === "tour-caption");

    assert.deepEqual(
      caption.sourceIds.map(String).sort(),
      [interviewAId, ferryTimetableId].sort(),
    );
    assert.deepEqual(
      translation.sourceIds.map(String).sort(),
      [interviewAId, ferryTimetableId].sort(),
    );
    assert.equal(
      translation.sourceLineage.find((e) => e.sourceSlug === "interview-a").depth,
      2,
    );
  });
});
