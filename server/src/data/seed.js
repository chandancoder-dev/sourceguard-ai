import path from "node:path";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import "../config/env.js";
import { connectDB } from "../config/db.js";
import { AuditLog, Consent, DerivedContent, Source } from "../models/index.js";

const buildLineage = (sources, slug) =>
  sources.map(({ source, path: parentPath }) => ({
    sourceId: source._id,
    sourceSlug: source.slug,
    sourceTitle: source.title,
    path: [...parentPath, slug],
    depth: parentPath.length,
  }));

const upsertSource = async (data) => {
  const { accessPermissions, ...stableFields } = data;
  return Source.findOneAndUpdate(
    { slug: data.slug },
    {
      $set: stableFields,
      $setOnInsert: { accessPermissions },
    },
    { upsert: true, returnDocument: "after", runValidators: true },
  );
};

const upsertDerived = async (data) =>
  DerivedContent.findOneAndUpdate(
    { slug: data.slug },
    { $set: data },
    { upsert: true, returnDocument: "after", runValidators: true },
  );

const upsertConsent = async (data) =>
  Consent.findOneAndUpdate(
    {
      subjectId: data.subjectId,
      sourceId: data.sourceId,
      consentVersion: data.consentVersion,
    },
    { $setOnInsert: data },
    { upsert: true, returnDocument: "after", runValidators: true },
  );

const upsertAuditLog = async (data) =>
  AuditLog.findOneAndUpdate(
    { eventKey: data.eventKey },
    { $setOnInsert: data },
    { upsert: true, returnDocument: "after", runValidators: true },
  );

export const seedMuseumArchive = async () => {
  const interviewA = await upsertSource({
    slug: "interview-a",
    title: "Interview A",
    sourceType: "original_interview",
    owner: "Lina",
    description:
      "Lina's original oral-history interview about the old ferry landing and the people carrying blue ribbons.",
    content: [
      "I still remember standing at the old ferry landing before sunrise as commuters gathered along the timber pier carrying blue ribbons.",
      "[SYNTHETIC SAMPLE TEXT FOR DEMONSTRATION — not supplied by HackOrbit]:",
      "In this sample interview excerpt, Lina explains that neighbors tied blue ribbons to their coats and bags to identify volunteers helping older passengers board safely during the low-light winter crossing.",
    ].join(" "),
    accessPermissions: {
      publicAccess: true,
      staffResearch: true,
      translationAllowed: true,
      consentRequired: true,
    },
    isIndependentPublicSource: false,
    status: "active",
  });

  const ferryTimetable = await upsertSource({
    slug: "ferry-timetable",
    title: "Ferry Timetable",
    sourceType: "public_record",
    owner: "Harbor Transit Authority",
    description:
      "Independent public transit timetable listing the 06:00 ferry departure from the old ferry landing.",
    content:
      "Harbor Transit Authority — Public Schedule: Old Ferry Landing morning service. First daily departure: 06:00. Subsequent departures operate every 45 minutes until 20:15.",
    accessPermissions: {
      publicAccess: true,
      staffResearch: true,
      translationAllowed: true,
      consentRequired: false,
    },
    isIndependentPublicSource: true,
    status: "active",
  });

  const newspaperClipping = await upsertSource({
    slug: "newspaper-clipping",
    title: "Independent Newspaper Clipping",
    sourceType: "public_record",
    owner: "Harbor Chronicle Archive",
    description:
      "Independent public newspaper clipping confirming that people carried blue ribbons at the ferry landing. It does not state why they carried them.",
    content:
      "Harbor Chronicle — Public Archive Clipping: Observers reported people carrying blue ribbons at the old ferry landing during the early morning departure. The report does not establish why passengers carried the ribbons.",
    accessPermissions: {
      publicAccess: true,
      staffResearch: true,
      translationAllowed: true,
      consentRequired: false,
    },
    isIndependentPublicSource: true,
    status: "active",
  });

  const interviewTranscript = await upsertDerived({
    slug: "interview-transcript",
    title: "Interview Transcript",
    documentType: "transcript",
    content: [
      "TRANSCRIPT (Derived from Interview A — Lina):",
      "Lina recalls the old ferry landing and people carrying blue ribbons before the early morning crossing.",
      "[SYNTHETIC SAMPLE TEXT FOR DEMONSTRATION — not supplied by HackOrbit]:",
      "She notes that the blue ribbons signaled neighbors volunteering to assist older passengers safely onto the ferry.",
    ].join(" "),
    parentDocumentIds: [
      {
        documentId: interviewA._id,
        documentModel: "Source",
        slug: interviewA.slug,
        title: interviewA.title,
      },
    ],
    sourceIds: [interviewA._id],
    sourceLineage: buildLineage(
      [{ source: interviewA, path: [interviewA.slug] }],
      "interview-transcript",
    ),
  });

  const tourCaption = await upsertDerived({
    slug: "tour-caption",
    title: "Tour Caption",
    documentType: "tour_caption",
    content: [
      "EXHIBIT CAPTION (Derived from Interview A and Ferry Timetable):",
      "At the old ferry landing, the first daily ferry departed at 06:00 according to the public timetable.",
      "Oral history from Lina's interview describes passengers carrying blue ribbons for the early crossing.",
      "[SYNTHETIC SAMPLE TEXT FOR DEMONSTRATION — not supplied by HackOrbit]:",
      "Lina's account notes the ribbons marked volunteers helping older passengers board in the dark.",
    ].join(" "),
    parentDocumentIds: [
      {
        documentId: interviewA._id,
        documentModel: "Source",
        slug: interviewA.slug,
        title: interviewA.title,
      },
      {
        documentId: ferryTimetable._id,
        documentModel: "Source",
        slug: ferryTimetable.slug,
        title: ferryTimetable.title,
      },
    ],
    sourceIds: [interviewA._id, ferryTimetable._id],
    sourceLineage: buildLineage(
      [
        { source: interviewA, path: [interviewA.slug] },
        { source: ferryTimetable, path: [ferryTimetable.slug] },
      ],
      "tour-caption",
    ),
  });

  const spanishAudioTranslation = await upsertDerived({
    slug: "spanish-audio-translation",
    title: "Spanish Audio Translation",
    documentType: "translation",
    content: [
      "TRADUCCIÓN DE AUDIO (Derived from Tour Caption):",
      "En el antiguo embarcadero del ferry, el primer viaje diario salía a las 06:00 según el horario público.",
      "El relato oral de la entrevista de Lina describe a personas que llevaban cintas azules durante el cruce de la mañana.",
      "[SYNTHETIC SAMPLE TEXT FOR DEMONSTRATION — not supplied by HackOrbit]:",
      "Según la muestra del relato, las cintas azules identificaban a voluntarios que ayudaban a los pasajeros mayores a abordar.",
    ].join(" "),
    parentDocumentIds: [
      {
        documentId: tourCaption._id,
        documentModel: "DerivedContent",
        slug: tourCaption.slug,
        title: tourCaption.title,
      },
    ],
    sourceIds: [interviewA._id, ferryTimetable._id],
    sourceLineage: buildLineage(
      [
        { source: interviewA, path: [interviewA.slug, tourCaption.slug] },
        { source: ferryTimetable, path: [ferryTimetable.slug, tourCaption.slug] },
      ],
      "spanish-audio-translation",
    ),
  });

  const savedChatbotResponse = await upsertDerived({
    slug: "saved-chatbot-response",
    title: "Saved Chatbot Response",
    documentType: "chatbot_response",
    content: [
      "SAVED RESPONSE (Derived from Tour Caption):",
      "The public timetable lists a 06:00 ferry departure from the old ferry landing.",
      "Lina's interview also recalls people carrying blue ribbons there.",
      "[SYNTHETIC SAMPLE TEXT FOR DEMONSTRATION — not supplied by HackOrbit]:",
      "In the synthetic interview excerpt, the ribbons identified neighbors helping older passengers board safely.",
    ].join(" "),
    parentDocumentIds: [
      {
        documentId: tourCaption._id,
        documentModel: "DerivedContent",
        slug: tourCaption.slug,
        title: tourCaption.title,
      },
    ],
    sourceIds: [interviewA._id, ferryTimetable._id],
    sourceLineage: buildLineage(
      [
        { source: interviewA, path: [interviewA.slug, tourCaption.slug] },
        { source: ferryTimetable, path: [ferryTimetable.slug, tourCaption.slug] },
      ],
      "saved-chatbot-response",
    ),
  });

  const linaConsent = await upsertConsent({
    subjectId: "lina",
    sourceId: interviewA._id,
    publicUse: true,
    staffResearchUse: true,
    publicTranslation: true,
    consentVersion: 1,
    status: "active",
    withdrawnAt: null,
  });

  await upsertAuditLog({
    eventKey: "seed:archive-initialized:v1",
    eventType: "archive_seeded",
    actor: "system",
    sourceId: null,
    audience: "system",
    action: "Initialized museum archive with 3 sources and 4 derived documents",
    timestamp: new Date(),
    metadata: {
      sourceSlugs: [interviewA.slug, ferryTimetable.slug, newspaperClipping.slug],
      derivedSlugs: [
        interviewTranscript.slug,
        tourCaption.slug,
        spanishAudioTranslation.slug,
        savedChatbotResponse.slug,
      ],
    },
  });

  await upsertAuditLog({
    eventKey: "seed:consent:lina:interview-a:v1",
    eventType: "CONSENT_INITIALIZED",
    actor: "system",
    sourceId: interviewA._id,
    audience: "internal",
    action: "Recorded Lina's initial active consent (version 1) for Interview A",
    timestamp: new Date(),
    metadata: {
      subjectId: linaConsent.subjectId,
      previousConsentVersion: null,
      newConsentVersion: linaConsent.consentVersion,
      changedPermissions: {
        publicUse: linaConsent.publicUse,
        staffResearchUse: linaConsent.staffResearchUse,
        publicTranslation: linaConsent.publicTranslation,
      },
      decisionExplanation:
        "Initial active consent granted for public use, staff research, and public translation.",
      status: linaConsent.status,
    },
  });

  return {
    sources: [interviewA, ferryTimetable, newspaperClipping],
    derivedDocuments: [
      interviewTranscript,
      tourCaption,
      spanishAudioTranslation,
      savedChatbotResponse,
    ],
    consent: linaConsent,
  };
};

const runCli = async () => {
  try {
    await connectDB();
    const result = await seedMuseumArchive();

    console.log("Museum archive seed completed successfully.");
    console.log(`- Sources: ${result.sources.length}`);
    console.log(`- Derived documents: ${result.derivedDocuments.length}`);
    console.log(
      `- Initial consent: ${result.consent.subjectId} (v${result.consent.consentVersion}, status: ${result.consent.status})`,
    );
  } catch (error) {
    console.error("Museum archive seed failed:", error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
};

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  runCli();
}
