/**
 * Media storage (Cloudflare R2 first, any S3 compatible bucket as a fallback).
 *
 * Production media must not live on the dyno: Heroku's filesystem is ephemeral
 * and a restart wipes it. This module talks to Cloudflare R2 through its
 * S3 compatible API and supports two upload paths:
 *
 *   1. Direct (presigned PUT) - the browser uploads straight to R2. Cheaper and
 *      faster, used by the app for posts, stories, avatars and banners.
 *   2. Server upload - the file goes through the API (multipart). Used as a
 *      fallback when direct upload is unavailable, or if the bucket CORS
 *      policy has not been configured yet.
 *
 * Configuration (either naming works):
 *
 *   CLOUDFLARE_ACCOUNT_ID    the 32 character account id (R2 only)
 *   R2_BUCKET_NAME           bucket name                    (S3_BUCKET)
 *   R2_ENDPOINT              https://<account>.r2.cloudflarestorage.com
 *   R2_ACCESS_KEY_ID         token Access Key ID            (S3_ACCESS_KEY_ID)
 *   R2_SECRET_ACCESS_KEY     token Secret Access Key        (S3_SECRET_ACCESS_KEY)
 *   R2_PUBLIC_URL            https://pub-xxxx.r2.dev or a custom domain
 *
 * Without credentials the API falls back to the local `uploads/` folder, which
 * keeps development working offline.
 */
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import "dotenv/config";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const UPLOAD_DIR = path.resolve(process.cwd(), "uploads");
const LOCAL_UPLOAD_PREFIX = "/uploads/";
const MEDIA_FIELD_KEYS = new Set(["image", "bannerUrl", "mediaUrl"]);

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

/**
 * Checks whether a stored media URL points to a local `/uploads/...` file that
 * still exists on disk. Missing local files (e.g. wiped by an ephemeral dyno
 * restart) resolve to `null` so clients do not request dead URLs and log 404s.
 */
export function resolveAvailableMediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (!url.startsWith(LOCAL_UPLOAD_PREFIX)) return url;

  const relativePath = url.slice(LOCAL_UPLOAD_PREFIX.length).split(/[?#]/)[0];
  if (!relativePath) return null;

  const resolvedPath = path.resolve(UPLOAD_DIR, relativePath);
  if (!resolvedPath.startsWith(`${UPLOAD_DIR}${path.sep}`)) return null;

  return fs.existsSync(resolvedPath) ? url : null;
}

/**
 * Recursively clears `image`, `bannerUrl`, and `mediaUrl` fields whose local
 * `/uploads/...` file is missing from disk before serializing API responses.
 */
export function sanitizeMediaFields<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeMediaFields(item)) as unknown as T;
  }

  if (value && typeof value === "object") {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }

    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(source)) {
      if (MEDIA_FIELD_KEYS.has(key) && typeof entry === "string") {
        out[key] = resolveAvailableMediaUrl(entry);
      } else {
        out[key] = sanitizeMediaFields(entry);
      }
    }
    return out as T;
  }

  return value;
}

const readEnv = (name: string): string | undefined => {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
};

const accountId = readEnv("CLOUDFLARE_ACCOUNT_ID");
const bucket = readEnv("R2_BUCKET_NAME") || readEnv("S3_BUCKET");
const endpoint =
  readEnv("R2_ENDPOINT") ||
  readEnv("S3_ENDPOINT") ||
  (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : undefined);
const accessKeyId = readEnv("R2_ACCESS_KEY_ID") || readEnv("S3_ACCESS_KEY_ID");
const secretAccessKey =
  readEnv("R2_SECRET_ACCESS_KEY") || readEnv("S3_SECRET_ACCESS_KEY");
const publicBase = (
  readEnv("R2_PUBLIC_URL") ||
  readEnv("S3_PUBLIC_URL") ||
  (endpoint && bucket ? `${endpoint}/${bucket}` : undefined)
)?.replace(/\/+$/, "");

export type StorageMode = "r2" | "s3" | "local";

function detectMode(): StorageMode {
  if (!bucket || !accessKeyId || !secretAccessKey) return "local";

  const isR2 =
    Boolean(readEnv("R2_ACCOUNT_ID") || readEnv("R2_BUCKET_NAME") || readEnv("R2_ENDPOINT")) ||
    (endpoint ?? "").includes(".r2.cloudflarestorage.com");

  return isR2 ? "r2" : "s3";
}

export const storageMode: StorageMode = detectMode();
export const isRemoteStorageEnabled = storageMode !== "local";
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/heic",
  "image/heif",
  "image/avif",
] as const;

export const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/ogg",
  "video/quicktime",
  "video/x-msvideo",
  "video/avi",
  "video/mov",
  "video/mkv",
  "video/x-matroska",
] as const;

export function isAllowedContentType(contentType: string): boolean {
  const normalized = contentType.split(";")[0].trim().toLowerCase();
  return (
    (ALLOWED_IMAGE_TYPES as readonly string[]).includes(normalized) ||
    (ALLOWED_VIDEO_TYPES as readonly string[]).includes(normalized)
  );
}

export function kindForContentType(contentType: string): "image" | "video" {
  return contentType.toLowerCase().startsWith("video/") ? "video" : "image";
}

let client: S3Client | null = null;

function getClient(): S3Client {
  if (!client) {
    client = new S3Client({
      region: readEnv("R2_REGION") || readEnv("S3_REGION") || "auto",
      endpoint,
      // R2 works with virtual-hosted style, but path style also works and is
      // required by MinIO and some Supabase setups.
      forcePathStyle: Boolean(endpoint) && !(endpoint ?? "").includes(".r2.cloudflarestorage.com"),
      credentials: {
        accessKeyId: accessKeyId!,
        secretAccessKey: secretAccessKey!,
      },
    });
  }
  return client;
}

export function buildFileName(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase() || ".bin";
  return `${randomUUID()}${ext}`;
}

/** Object key: users/<userId>/<kind>/<uuid><ext> */
export function buildObjectKey(input: {
  userId: string;
  kind: "image" | "video";
  originalName?: string;
}): string {
  const ext = input.originalName
    ? path.extname(input.originalName).toLowerCase()
    : "";
  const safeExt = /^\.[a-z0-9]{1,8}$/.test(ext) ? ext : "";
  return `users/${input.userId}/${input.kind}/${randomUUID()}${safeExt}`;
}

export function getPublicUrl(key: string): string {
  if (!publicBase) {
    return `/uploads/${path.basename(key)}`;
  }
  return `${publicBase}/${key.replace(/^\/+/, "")}`;
}

export interface StoredUpload {
  url: string;
  key: string;
  provider: StorageMode;
}

/**
 * Stores a file received by the API (multipart upload).
 * Local mode writes through multer's diskStorage, so only the URL is built.
 */
export async function persistUpload(file: {
  userId: string;
  filename: string;
  mimetype: string;
  buffer?: Buffer;
  kind?: "image" | "video";
}): Promise<StoredUpload> {
  const kind = file.kind ?? kindForContentType(file.mimetype);

  if (!isRemoteStorageEnabled) {
    return {
      url: `/uploads/${file.filename}`,
      key: file.filename,
      provider: "local",
    };
  }

  if (!file.buffer) {
    throw new Error("Remote storage expects an in-memory file buffer");
  }

  // Reuse the generated file name (uuid + extension) inside a per-user prefix.
  const key = `users/${file.userId}/${kind}/${file.filename}`;

  await getClient().send(
    new PutObjectCommand({
      Bucket: bucket!,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
    }),
  );

  return { url: getPublicUrl(key), key, provider: storageMode };
}

export interface PresignedUpload {
  uploadUrl: string;
  key: string;
  publicUrl: string;
  headers: Record<string, string>;
  expiresIn: number;
  provider: StorageMode;
}

/**
 * Creates a short lived URL the browser can PUT the file to.
 * The Content-Type is signed, so the client must send the exact same header.
 */
export async function createPresignedUpload(input: {
  userId: string;
  fileName: string;
  contentType: string;
  size: number;
  kind: "image" | "video";
}): Promise<PresignedUpload> {
  if (!isRemoteStorageEnabled) {
    throw new Error("Direct upload is only available with remote storage configured");
  }

  if (input.size > MAX_UPLOAD_BYTES) {
    throw new Error("File too large. Maximum size is 20MB.");
  }

  if (!isAllowedContentType(input.contentType)) {
    throw new Error(`File type not allowed: ${input.contentType}`);
  }

  const key = buildObjectKey({
    userId: input.userId,
    kind: input.kind,
    originalName: input.fileName,
  });

  const command = new PutObjectCommand({
    Bucket: bucket!,
    Key: key,
    ContentType: input.contentType,
  });

  const expiresIn = 300;
  const uploadUrl = await getSignedUrl(getClient(), command, { expiresIn });

  return {
    uploadUrl,
    key,
    publicUrl: getPublicUrl(key),
    headers: { "Content-Type": input.contentType },
    expiresIn,
    provider: storageMode,
  };
}

/** Verifies a direct upload really landed in the bucket. */
export async function verifyUploadedObject(key: string) {
  if (!isRemoteStorageEnabled) return null;

  try {
    const result = await getClient().send(
      new HeadObjectCommand({ Bucket: bucket!, Key: key }),
    );

    return {
      contentType: result.ContentType ?? null,
      size: result.ContentLength ?? null,
    };
  } catch {
    return null;
  }
}

/** Removes the object from R2, or the file from the local uploads folder. */
export async function deleteStoredObject(key: string): Promise<void> {
  if (!key) return;

  if (!isRemoteStorageEnabled) {
    const filePath = path.join(UPLOAD_DIR, path.basename(key));
    await fs.promises.unlink(filePath).catch(() => undefined);
    return;
  }

  await getClient()
    .send(new DeleteObjectCommand({ Bucket: bucket!, Key: key }))
    .catch((error) => {
      console.error("DELETE STORAGE OBJECT ERROR:", error);
    });
}
