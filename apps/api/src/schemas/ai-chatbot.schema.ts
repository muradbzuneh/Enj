import { z } from "zod";

export const aiChatMessageSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Please enter a message for the AI assistant")
    .max(1500, "Message cannot exceed 1500 characters"),
  context: z
    .object({
      page: z.string().trim().max(100).optional(),
      draftText: z.string().trim().max(500).optional(),
    })
    .optional(),
});

export type AiChatMessageInput = z.infer<typeof aiChatMessageSchema>;
