import { API_BASE_URL, ensureApiBaseUrl } from "./api/client";

export interface UploadResult {
  url: string;
  type: "image" | "video";
}

interface UploadConfig {
  storage: "r2" | "s3" | "local";
  directUpload: boolean;
  maxFileSize: number;
}

const FALLBACK_MAX_BYTES = 20 * 1024 * 1024;

/**
 * Set when a direct upload fails (the usual cause is a missing bucket CORS
 * rule for this origin). Later uploads in the same session skip the doomed
 * presign + PUT attempt and go straight to the API multipart route.
 */
let directUploadBlocked = false;

/** Cached /api/upload/config - storage never changes within a session. */
let configPromise: Promise<UploadConfig | null> | null = null;

async function getUploadConfig(): Promise<UploadConfig | null> {
  if (!configPromise) {
    configPromise = fetch(`${API_BASE_URL}/api/upload/config`, {
      credentials: "include",
      cache: "no-store",
    })
      .then((res) => (res.ok ? (res.json() as Promise<{ data: UploadConfig }>) : null))
      .then((payload) => payload?.data ?? null)
      .catch(() => null);
  }
  return configPromise;
}

function kindOf(file: File): "image" | "video" {
  return file.type.startsWith("video/") ? "video" : "image";
}

/**
 * Uploads straight to Cloudflare R2 with a presigned PUT URL.
 *
 * The API signs a short lived URL for this user, the browser sends the file to
 * R2 (never through the API dyno), then the API verifies the object and records
 * it in the database.
 */
async function uploadDirect(file: File): Promise<UploadResult> {
  const presignResponse = await fetch(`${API_BASE_URL}/api/upload/presign`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: file.name,
      contentType: file.type,
      size: file.size,
      kind: kindOf(file),
    }),
  });

  const presign = await presignResponse.json().catch(() => ({}));
  if (!presignResponse.ok) {
    throw new Error(presign?.message || `Could not prepare the upload (${presignResponse.status})`);
  }

  const putResponse = await fetch(presign.data.uploadUrl, {
    method: "PUT",
    headers: presign.data.headers,
    body: file,
  });

  if (!putResponse.ok) {
    throw new Error(`Storage rejected the upload (${putResponse.status})`);
  }

  const completeResponse = await fetch(`${API_BASE_URL}/api/upload/complete`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key: presign.data.key }),
  });

  const complete = await completeResponse.json().catch(() => ({}));
  if (!completeResponse.ok) {
    throw new Error(complete?.message || `Could not confirm the upload (${completeResponse.status})`);
  }

  return { url: complete.data.url, type: complete.data.type };
}

/** Server upload path: multipart through the API (local storage fallback). */
async function uploadMultipart(file: File): Promise<UploadResult> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/api/upload`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result.message || `Upload failed (${response.status})`);
  }

  return { url: result.data.url, type: result.data.type };
}

export async function uploadFile(file: File): Promise<UploadResult> {
  await ensureApiBaseUrl();

  const config = await getUploadConfig();
  const maxBytes = config?.maxFileSize ?? FALLBACK_MAX_BYTES;

  if (file.size > maxBytes) {
    throw new Error(`File too large. Maximum size is ${Math.round(maxBytes / (1024 * 1024))}MB.`);
  }

  // Prefer the direct R2 upload. If the bucket is not configured, CORS blocks
  // the PUT, or anything else goes wrong, fall back to the API multipart route
  // so the user never loses an attachment.
  if (config?.directUpload && !directUploadBlocked) {
    try {
      return await uploadDirect(file);
    } catch (error) {
      directUploadBlocked = true;
      console.warn("[upload] direct upload failed, falling back to the API", error);
    }
  }

  return uploadMultipart(file);
}
