import { API_BASE_URL } from "./api/client";

const VIDEO_URL_PATTERN = /\.(mp4|webm|ogg|mov|avi|mkv|quicktime)([?#].*)?$/i;

export function resolveMediaUrl(url: string | null | undefined): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:')) return url;
  return `${API_BASE_URL}${url}`;
}

/** Checks whether a media URL points to a video asset without false positives on filenames containing "video". */
export function isVideoMediaUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  return VIDEO_URL_PATTERN.test(url) || /\/video\//i.test(url);
}
