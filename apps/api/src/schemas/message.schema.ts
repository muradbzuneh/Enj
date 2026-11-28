import { z } from "zod";
import { safeMediaUrlSchema } from "./media.schema.js";

export const MAX_MESSAGE_LENGTH = 4000;

export const createConversationSchema = z.object({
  participantId: z.string().trim().min(1, "participantId is required"),
});

export const createMessageSchema = z
  .object({
    content: z
      .string()
      .trim()
      .max(MAX_MESSAGE_LENGTH, `Message cannot exceed ${MAX_MESSAGE_LENGTH} characters`)
      .optional()
      .default(""),
    mediaUrl: safeMediaUrlSchema.optional().nullable().default(null),
    mediaType: z.enum(["image", "video"]).optional().nullable().default(null),
    replyToId: z.string().trim().min(1).optional().nullable().default(null),
    expiresInSeconds: z
      .coerce
      .number()
      .int()
      .positive()
      .max(7 * 24 * 60 * 60)
      .optional()
      .nullable()
      .default(null),
  })
  .refine((data) => Boolean(data.content.trim()) || Boolean(data.mediaUrl), {
    message: "Message must have text or attached media",
  });
