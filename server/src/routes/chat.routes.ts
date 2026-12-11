import { Router } from "express";
import { chatHandler } from "../controllers/chat.controller";
import { authenticate } from "../middleware/auth.middleware";

const router = Router();

router.use(authenticate);

router.post("/", chatHandler);

export default router;
