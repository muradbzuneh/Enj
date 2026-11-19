import type { Request, Response } from "express";

import {
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  MAX_UPLOAD_BYTES,
  buildFileName,
  createPresignedUpload,
  getPublicUrl,
  isAllowedContentType,
  isRemoteStorageEnabled,
  kindForContentType,
  persistUpload,
  storageMode,
  verifyUploadedObject,
} from "../lib/storage.js";
import { recordMediaAsset } from "../lib/media-assets.js";

/**
 * What the frontend needs to choose an upload strategy.
 * `directUpload` is true when R2 (or another S3 compatible bucket) is set up.
 */
export async function getUploadConfig(_req: Request, res: Response) {
  return res.json({
    status: "success",
    data: {
      storage: storageMode,
      directUpload: isRemoteStorageEnabled,
      maxFileSize: MAX_UPLOAD_BYTES,
      imageTypes: ALLOWED_IMAGE_TYPES,
      videoTypes: ALLOWED_VIDEO_TYPES,
    },
  });
}

/**
 * Multipart upload through the API. Works with R2 and with local disk, and is
 * the fallback when a direct upload is not possible.
 */
export async function uploadFile(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;
    const file = req.file;
    if (!file) {
      return res.status(400).json({ status: "error", message: "No file provided" });
    }

    const kind = kindForContentType(file.mimetype);
    // diskStorage sets `filename`, memoryStorage (remote mode) does not.
    const filename = file.filename || buildFileName(file.originalname);

    const stored = await persistUpload({
      userId: user.id,
      filename,
      mimetype: file.mimetype,
      buffer: file.buffer,
      kind,
    });

    await recordMediaAsset({
      userId: user.id,
      key: stored.key,
      url: stored.url,
      provider: stored.provider,
      kind,
      mimeType: file.mimetype,
      size: file.size,
      verified: true,
    });

    return res.json({
      status: "success",
      data: { url: stored.url, type: kind, filename, key: stored.key, provider: stored.provider },
    });
  } catch (error) {
    console.error("UPLOAD ERROR:", error);
    return res.status(500).json({ status: "error", message: "Upload failed" });
  }
}

/**
 * Returns a presigned PUT URL so the browser can upload straight to R2.
 * This avoids pushing large images/videos through the API dyno.
 */
export async function presignUpload(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;
    const { fileName, contentType, size, kind } = req.body;

    if (!isAllowedContentType(contentType)) {
      return res.status(400).json({
        status: "error",
        message: `File type not allowed: ${contentType}`,
      });
    }

    const upload = await createPresignedUpload({
      userId: user.id,
      fileName,
      contentType,
      size,
      kind: kind ?? kindForContentType(contentType),
    });

    return res.status(201).json({ status: "success", data: upload });
  } catch (error: any) {
    console.error("PRESIGN UPLOAD ERROR:", error);

    const notConfigured = /remote storage configured/i.test(error?.message || "");
    return res.status(notConfigured ? 400 : 500).json({
      status: "error",
      message: error?.message || "Unable to prepare the upload",
    });
  }
}

/**
 * Confirms a direct upload. The object is checked with a HEAD request, then
 * the registry row is written and the public URL returned to the client.
 */
export async function completeUpload(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;
    const { key } = req.body;

    // A user may only confirm files inside their own prefix.
    if (!key.startsWith(`users/${user.id}/`)) {
      return res.status(403).json({ status: "error", message: "Invalid upload key" });
    }

    const object = await verifyUploadedObject(key);
    if (!object) {
      return res.status(400).json({
        status: "error",
        message: "The upload was not found in storage. Please try again.",
      });
    }

    if (object.size && object.size > MAX_UPLOAD_BYTES) {
      return res.status(400).json({
        status: "error",
        message: "File too large. Maximum size is 20MB.",
      });
    }

    const mimeType = object.contentType || "application/octet-stream";
    const kind = kindForContentType(mimeType);
    const url = getPublicUrl(key);

    await recordMediaAsset({
      userId: user.id,
      key,
      url,
      provider: storageMode,
      kind,
      mimeType,
      size: object.size,
      verified: true,
    });

    return res.json({
      status: "success",
      data: { url, key, type: kind, provider: storageMode },
    });
  } catch (error) {
    console.error("COMPLETE UPLOAD ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to confirm the upload" });
  }
}
