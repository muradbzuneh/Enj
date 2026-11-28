import cors from "cors";

const DEFAULT_VERCEL_ORIGINS = [
  "https://enj-nine.vercel.app",
  "https://code-alpha-enj-web.vercel.app",
];

function parseOriginList(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

/**
 * Returns the canonical list of trusted frontend and API origins.
 * Used across Better Auth, Express REST CORS, and Socket.IO handshakes.
 */
export function getTrustedOriginsForAuth(): string[] {
  const vercelUrl = process.env.VERCEL_URL?.trim();
  return Array.from(
    new Set([
      ...parseOriginList(process.env.FRONTEND_URL || "http://localhost:3000"),
      (process.env.BETTER_AUTH_URL || "http://localhost:4001").trim().replace(/\/+$/, ""),
      ...(vercelUrl ? [`https://${vercelUrl.replace(/^https?:\/\//, "")}`] : []),
      "http://localhost:*",
      "http://127.0.0.1:*",
      ...DEFAULT_VERCEL_ORIGINS,
      "https://*.vercel.app",
    ]),
  );
}

/**
 * Checks whether a browser `Origin` header is allowed to access the API with
 * credentials. Prevents arbitrary third-party sites from reflecting CORS headers
 * in production while permitting Vercel previews and configured origins.
 */
export function isOriginAllowed(
  origin?: string | null,
  nodeEnv = process.env.NODE_ENV,
): boolean {
  if (!origin) return true;
  if (nodeEnv !== "production") return true;

  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }

  const normalized = `${parsed.protocol}//${parsed.host}`;
  const exactOrigins = new Set([
    ...parseOriginList(process.env.FRONTEND_URL),
    ...(process.env.BETTER_AUTH_URL
      ? [process.env.BETTER_AUTH_URL.trim().replace(/\/+$/, "")]
      : []),
    ...(process.env.VERCEL_URL?.trim()
      ? [`https://${process.env.VERCEL_URL.trim().replace(/^https?:\/\//, "")}`]
      : []),
    ...DEFAULT_VERCEL_ORIGINS,
  ]);

  if (exactOrigins.has(normalized)) return true;

  if (
    parsed.protocol === "https:" &&
    !parsed.port &&
    parsed.hostname.endsWith(".vercel.app") &&
    parsed.hostname.length > ".vercel.app".length
  ) {
    return true;
  }

  return false;
}

/** Shared Express CORS middleware matching REST and Better Auth routes. */
export function createApiCorsMiddleware() {
  return cors({
    origin: (origin, callback) => {
      callback(null, isOriginAllowed(origin));
    },
    credentials: true,
  });
}
