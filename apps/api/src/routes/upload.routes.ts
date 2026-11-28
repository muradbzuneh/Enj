import { Router } from "express";

import {
  completeUpload,
  getUploadConfig,
  presignUpload,
  uploadFile,
} from "../controllers/upload.controller.js";
import { requireAuth } from "../middleware/require-auth.js";
import { createRateLimiter } from "../middleware/rate-limit.js";
import { validateBody } from "../middleware/validate.js";
import { upload, handleUploadError } from "../middleware/upload.js";
import { completeUploadSchema, presignUploadSchema } from "../schemas/upload.schema.js";

export const uploadRouter = Router();

const uploadLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  max: 30,
  keyPrefix: "upload",
  message: "Too many uploads. Please wait a few minutes and try again.",
});

// Public config: tells the client whether direct R2 uploads are available.
uploadRouter.get("/upload/config", getUploadConfig);

// Direct upload: ask for a presigned URL, PUT the file to R2, then confirm.
uploadRouter.post(
  "/upload/presign",
  requireAuth,
  uploadLimiter,
  validateBody(presignUploadSchema),
  presignUpload,
);
uploadRouter.post(
  "/upload/complete",
  requireAuth,
  uploadLimiter,
  validateBody(completeUploadSchema),
  completeUpload,
);

// Server upload fallback (also used when storage is local).
uploadRouter.post("/upload", requireAuth, uploadLimiter, upload.single("file"), handleUploadError, uploadFile);
