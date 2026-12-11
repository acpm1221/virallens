import { Router } from "express";
import {
  reprocessDocumentHandler,
  uploadDocumentHandler,
} from "../controllers/document.controller";
import { authenticate } from "../middleware/auth.middleware";
import { uploadMultipleDocuments } from "../middleware/upload.middleware";

const router = Router();

router.use(authenticate);

router.post("/upload", uploadMultipleDocuments, uploadDocumentHandler);
router.post("/:id/reprocess", reprocessDocumentHandler);

export default router;
