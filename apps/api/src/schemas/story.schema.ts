import { z } from "zod";
import { safeMediaUrlSchema } from "./media.schema.js";

export const createStorySchema = z
  .object({
    textContent: z
      .string()
      .trim()
      .max(200, "Story text cannot exceed 200 characters")
      .optional()
      .nullable(),
    mediaUrl: safeMediaUrlSchema.optional().nullable(),
    gradient: z
      .string()
      .trim()
      .max(120, "Gradient is too long")
      .optional(),
    moodEmoji: z
      .string()
      .trim()
      .max(16, "Mood emoji is too long")
      .optional()
      .nullable(),
  })
  .refine((data) => Boolean(data.textContent?.trim()) || Boolean(data.mediaUrl), {
    message: "Story must have text or media content",
  });

export type CreateStoryInput = z.infer<typeof createStorySchema>;
