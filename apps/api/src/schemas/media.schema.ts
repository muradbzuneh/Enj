import { z } from "zod";

/**
 * Validates media URLs stored in the database. Only relative `/uploads/...`
 * paths or `http(s)://` URLs are allowed, blocking `javascript:`, `data:`,
 * and other unsafe URI schemes.
 */
export function isSafeMediaUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (trimmed.startsWith("/uploads/")) {
    return !trimmed.includes("..") && !trimmed.includes("\\");
  }

  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const safeMediaUrlSchema = z
  .string()
  .trim()
  .max(2048, "Media URL is too long")
  .refine(isSafeMediaUrl, {
    message: "Media URL must be an https://, http://, or /uploads/ path",
  });
