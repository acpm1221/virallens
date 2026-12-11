import { Router } from "express";
import {
  chatHandler,
  clearChatHistoryHandler,
  deleteConversationHandler,
  getConversationMessagesHandler,
  listConversationsHandler,
  togglePinConversationHandler,
} from "../controllers/chat.controller";
import { authenticate } from "../middleware/auth.middleware";

const router = Router();

router.use(authenticate);

router.get("/", listConversationsHandler);
router.delete("/", clearChatHistoryHandler);
router.get("/:conversationId", getConversationMessagesHandler);
router.delete("/:conversationId", deleteConversationHandler);
router.patch("/:conversationId/pin", togglePinConversationHandler);
router.post("/", chatHandler);

export default router;
