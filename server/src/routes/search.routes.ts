import { Router } from "express";
import { searchDocumentsHandler } from "../controllers/search.controller";
import { authenticate } from "../middleware/auth.middleware";

const router = Router();

router.use(authenticate);

router.post("/", searchDocumentsHandler);

export default router;
