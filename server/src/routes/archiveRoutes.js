import { Router } from "express";
import {
  handleGetArchiveStats,
  handleGetSourceById,
  handleGetSourceLineage,
  handleListSources,
} from "../controllers/archiveController.js";

const router = Router();

router.get("/sources", handleListSources);
router.get("/sources/:id", handleGetSourceById);
router.get("/sources/:id/lineage", handleGetSourceLineage);
router.get("/archive/stats", handleGetArchiveStats);

export default router;
