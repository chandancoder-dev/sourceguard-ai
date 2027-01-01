import mongoose from "mongoose";
import { AuditLog, Consent, DerivedContent, Source } from "../models/index.js";
import { AppError } from "../utils/errors.js";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

const assertValidObjectId = (id) => {
  if (!id || !OBJECT_ID_REGEX.test(id) || !mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(
      "Invalid source id. Expected a 24-character hexadecimal ObjectId.",
      400,
      "INVALID_SOURCE_ID",
    );
  }
};

const formatSource = (doc, derivedCount = 0) => ({
  id: doc._id.toString(),
  slug: doc.slug,
  title: doc.title,
  sourceType: doc.sourceType,
  classification: doc.isIndependentPublicSource
    ? "independent_public_source"
    : "original_source",
  content: doc.content,
  description: doc.description,
  owner: doc.owner,
  accessPermissions: doc.accessPermissions,
  isIndependentPublicSource: doc.isIndependentPublicSource,
  status: doc.status,
  derivedDocumentCount: derivedCount,
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

const formatDerivedDocument = (doc) => ({
  id: doc._id.toString(),
  slug: doc.slug,
  title: doc.title,
  documentType: doc.documentType,
  content: doc.content,
  parentDocumentIds: doc.parentDocumentIds.map((parent) => ({
    documentId: parent.documentId.toString(),
    documentModel: parent.documentModel,
    slug: parent.slug,
    title: parent.title,
  })),
  sourceIds: doc.sourceIds.map((sourceId) => sourceId.toString()),
  sourceLineage: doc.sourceLineage.map((entry) => ({
    sourceId: entry.sourceId.toString(),
    sourceSlug: entry.sourceSlug,
    sourceTitle: entry.sourceTitle,
    path: entry.path,
    depth: entry.depth,
  })),
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

const buildLineageTree = (rootId, derivedDocs) => {
  const childrenByParentId = new Map();

  for (const doc of derivedDocs) {
    for (const parent of doc.parentDocumentIds) {
      const parentKey = parent.documentId.toString();
      if (!childrenByParentId.has(parentKey)) {
        childrenByParentId.set(parentKey, []);
      }
      childrenByParentId.get(parentKey).push(doc);
    }
  }

  const buildNodes = (parentId, visited = new Set()) => {
    const children = childrenByParentId.get(parentId) || [];

    return children.map((child) => {
      const childId = child._id.toString();
      const nextVisited = new Set(visited);

      if (nextVisited.has(childId)) {
        return {
          id: childId,
          slug: child.slug,
          title: child.title,
          documentType: child.documentType,
          sourceIds: child.sourceIds.map((id) => id.toString()),
          children: [],
        };
      }

      nextVisited.add(childId);

      return {
        id: childId,
        slug: child.slug,
        title: child.title,
        documentType: child.documentType,
        sourceIds: child.sourceIds.map((id) => id.toString()),
        children: buildNodes(childId, nextVisited),
      };
    });
  };

  return buildNodes(rootId);
};

export const listSources = async () => {
  const [sources, derivedCounts] = await Promise.all([
    Source.find().sort({ isIndependentPublicSource: 1, createdAt: 1 }).lean(),
    DerivedContent.aggregate([
      { $unwind: "$sourceIds" },
      { $group: { _id: "$sourceIds", count: { $sum: 1 } } },
    ]),
  ]);

  const countMap = new Map(
    derivedCounts.map((item) => [item._id.toString(), item.count]),
  );

  const items = sources.map((source) =>
    formatSource(source, countMap.get(source._id.toString()) || 0),
  );

  return {
    count: items.length,
    sources: items,
  };
};

export const getSourceById = async (id) => {
  assertValidObjectId(id);

  const [source, derivedCount, activeConsent] = await Promise.all([
    Source.findById(id).lean(),
    DerivedContent.countDocuments({ sourceIds: id }),
    Consent.findOne({ sourceId: id })
      .sort({ consentVersion: -1 })
      .lean(),
  ]);

  if (!source) {
    throw new AppError("Source document not found.", 404, "SOURCE_NOT_FOUND");
  }

  return {
    source: formatSource(source, derivedCount),
    consent: activeConsent
      ? {
          subjectId: activeConsent.subjectId,
          publicUse: activeConsent.publicUse,
          staffResearchUse: activeConsent.staffResearchUse,
          publicTranslation: activeConsent.publicTranslation,
          consentVersion: activeConsent.consentVersion,
          status: activeConsent.status,
          withdrawnAt: activeConsent.withdrawnAt,
        }
      : null,
  };
};

export const getSourceLineage = async (id) => {
  assertValidObjectId(id);

  const source = await Source.findById(id).lean();
  if (!source) {
    throw new AppError("Source document not found.", 404, "SOURCE_NOT_FOUND");
  }

  const [derivedDocs, activeConsent] = await Promise.all([
    DerivedContent.find({ sourceIds: source._id }).sort({ createdAt: 1 }).lean(),
    Consent.findOne({ sourceId: source._id })
      .sort({ consentVersion: -1 })
      .lean(),
  ]);

  const rootId = source._id.toString();
  const lineageTree = buildLineageTree(rootId, derivedDocs);

  let maxDepth = 0;
  for (const doc of derivedDocs) {
    for (const entry of doc.sourceLineage) {
      if (entry.sourceId.toString() === rootId && entry.depth > maxDepth) {
        maxDepth = entry.depth;
      }
    }
  }

  return {
    source: formatSource(source, derivedDocs.length),
    consent: activeConsent
      ? {
          subjectId: activeConsent.subjectId,
          publicUse: activeConsent.publicUse,
          staffResearchUse: activeConsent.staffResearchUse,
          publicTranslation: activeConsent.publicTranslation,
          consentVersion: activeConsent.consentVersion,
          status: activeConsent.status,
        }
      : null,
    lineageTree,
    derivedDocuments: derivedDocs.map(formatDerivedDocument),
    provenanceSummary: {
      classification: source.isIndependentPublicSource
        ? "independent_public_source"
        : "original_source",
      totalDerivedDocuments: derivedDocs.length,
      directChildrenCount: lineageTree.length,
      maxDepth,
      independentSourceCount: 1,
      note: "Derived documents inherit provenance from this source and are not counted as independent sources.",
    },
  };
};

export const getArchiveStats = async () => {
  const [
    totalSources,
    independentPublicSources,
    totalDerivedDocuments,
    derivedByTypeAgg,
    activeConsents,
    auditLogsCount,
  ] = await Promise.all([
    Source.countDocuments(),
    Source.countDocuments({ isIndependentPublicSource: true }),
    DerivedContent.countDocuments(),
    DerivedContent.aggregate([
      { $group: { _id: "$documentType", count: { $sum: 1 } } },
    ]),
    Consent.aggregate([
      { $sort: { consentVersion: -1 } },
      { $group: { _id: "$sourceId", latest: { $first: "$$ROOT" } } },
      { $match: { "latest.status": { $in: ["active", "partially_withdrawn"] } } },
      { $count: "count" },
    ]),
    AuditLog.countDocuments(),
  ]);

  const originalSources = totalSources - independentPublicSources;
  const derivedByType = {};
  for (const item of derivedByTypeAgg) {
    derivedByType[item._id] = item.count;
  }

  const activeConsentsCount =
    Array.isArray(activeConsents) ? activeConsents[0]?.count || 0 : activeConsents;

  return {
    totalSources,
    originalSources,
    independentPublicSources,
    totalDerivedDocuments,
    totalArchiveRecords: totalSources + totalDerivedDocuments,
    derivedByType,
    activeConsents: activeConsentsCount,
    auditLogsCount,
    provenanceIntegrity: {
      independentSourceCount: totalSources,
      derivedCopyCount: totalDerivedDocuments,
      note: "Derived copies retain original source lineage and are not counted as independent sources.",
    },
  };
};
