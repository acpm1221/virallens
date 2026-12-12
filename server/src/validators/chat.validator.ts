import { z } from "zod";
import { MAX_SEARCH_TOP_K } from "./search.validator";

export const chatRequestSchema = z.object({
  conversationId: z
    .uuid("conversationId must be a valid UUID")
    .nullable()
    .optional(),
  question: z
    .string({ error: "Question is required and must be a string" })
    .trim()
    .min(1, "Question cannot be empty")
    .max(2000, "Question must not exceed 2000 characters"),
  documentIds: z
    .array(z.uuid("Each documentId must be a valid UUID"))
    .max(50, "Cannot filter by more than 50 documents at once")
    .optional(),
  topK: z
    .number({ error: "topK must be an integer between 1 and 10" })
    .int("topK must be an integer")
    .min(1, "topK must be at least 1")
    .max(MAX_SEARCH_TOP_K, `topK cannot exceed ${MAX_SEARCH_TOP_K}`)
    .optional(),
  editFromMessageId: z
    .uuid("editFromMessageId must be a valid UUID")
    .optional(),
});

export const conversationIdParamSchema = z.object({
  conversationId: z.uuid("Invalid conversation ID format"),
});

export const pinConversationBodySchema = z.object({
  isPinned: z.boolean({ error: "isPinned must be a boolean" }),
});
