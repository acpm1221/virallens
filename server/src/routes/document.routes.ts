import { Router } from "express";
import {
  deleteDocumentHandler,
  getDocumentHandler,
  listDocumentsHandler,
  reprocessDocumentHandler,
  uploadDocumentHandler,
} from "../controllers/document.controller";
import { authenticate } from "../middleware/auth.middleware";
import { uploadMultipleDocuments } from "../middleware/upload.middleware";

const router = Router();

router.use(authenticate);

router.get("/", listDocumentsHandler);
router.post("/upload", uploadMultipleDocuments, uploadDocumentHandler);
router.get("/:id", getDocumentHandler);
router.post("/:id/reprocess", reprocessDocumentHandler);
router.delete("/:id", deleteDocumentHandler);

export default router;
