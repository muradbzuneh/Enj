import { Router } from "express";

import {
  completeUpload,
  getUploadConfig,
  presignUpload,
  uploadFile,
} from "../controllers/upload.controller.js";
import { requireAuth } from "../middleware/require-auth.js";
import { validateBody } from "../middleware/validate.js";
import { upload, handleUploadError } from "../middleware/upload.js";
import { completeUploadSchema, presignUploadSchema } from "../schemas/upload.schema.js";

export const uploadRouter = Router();

// Public config: tells the client whether direct R2 uploads are available.
uploadRouter.get("/upload/config", getUploadConfig);

// Direct upload: ask for a presigned URL, PUT the file to R2, then confirm.
uploadRouter.post(
  "/upload/presign",
  requireAuth,
  validateBody(presignUploadSchema),
  presignUpload,
);
uploadRouter.post(
  "/upload/complete",
  requireAuth,
  validateBody(completeUploadSchema),
  completeUpload,
);

// Server upload fallback (also used when storage is local).
uploadRouter.post("/upload", requireAuth, upload.single("file"), handleUploadError, uploadFile);
