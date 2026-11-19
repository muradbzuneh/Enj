import { z } from "zod";

export const presignUploadSchema = z.object({
  fileName: z.string().min(1).max(255),
  contentType: z.string().min(3).max(120),
  size: z.coerce.number().int().positive(),
  kind: z.enum(["image", "video"]).optional(),
});

export const completeUploadSchema = z.object({
  key: z.string().min(1).max(500),
});

export type PresignUploadInput = z.infer<typeof presignUploadSchema>;
export type CompleteUploadInput = z.infer<typeof completeUploadSchema>;
