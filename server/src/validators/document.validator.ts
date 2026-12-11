import { z } from "zod";

export const documentIdParamSchema = z.object({
  id: z.uuid("Invalid document ID format"),
});
