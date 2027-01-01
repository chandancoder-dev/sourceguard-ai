import {
  getArchiveStats,
  getSourceById,
  getSourceLineage,
  listSources,
} from "../services/archiveService.js";

export const handleListSources = async (req, res) => {
  const result = await listSources();
  res.status(200).json({
    status: "ok",
    ...result,
  });
};

export const handleGetSourceById = async (req, res) => {
  const result = await getSourceById(req.params.id);
  res.status(200).json({
    status: "ok",
    ...result,
  });
};

export const handleGetSourceLineage = async (req, res) => {
  const result = await getSourceLineage(req.params.id);
  res.status(200).json({
    status: "ok",
    ...result,
  });
};

export const handleGetArchiveStats = async (req, res) => {
  const stats = await getArchiveStats();
  res.status(200).json({
    status: "ok",
    stats,
  });
};
