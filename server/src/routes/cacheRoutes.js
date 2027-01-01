import { Router } from "express";
import {
  handleGetCacheStats,
  handleGetCacheStatus,
  handleInvalidateCache,
} from "../controllers/cacheController.js";

const router = Router();

router.get("/cache/stats", handleGetCacheStats);
router.get("/cache/:id/status", handleGetCacheStatus);
router.post("/cache/invalidate", handleInvalidateCache);

export default router;
