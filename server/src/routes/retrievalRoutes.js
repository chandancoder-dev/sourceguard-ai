import { Router } from "express";
import {
  handleQueryArchive,
  handleReconstructPublicCaption,
  handleRetrieveDocument,
  handleRetrieveSource,
  handleTranslatePublic,
} from "../controllers/retrievalController.js";

const router = Router();

router.post("/retrieval/query", handleQueryArchive);
router.get("/retrieval/document/:id", handleRetrieveDocument);
router.get("/retrieval/source/:id", handleRetrieveSource);
router.post("/retrieval/reconstruct-public-caption", handleReconstructPublicCaption);
router.post("/retrieval/translate-public", handleTranslatePublic);

export default router;
