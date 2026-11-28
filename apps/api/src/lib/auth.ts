import crypto from "crypto";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";

import { sendPasswordResetEmail } from "./email.js";
import { prisma } from "./prisma.js";

/**
 * FRONTEND_URL may hold a comma separated list of allowed origins, e.g.
 * "http://localhost:3000,https://enj.example.com". The API origin itself is
 * always trusted so the auth callbacks work.
 */
const trustedOrigins = Array.from(
  new Set(
    [
      ...(process.env.FRONTEND_URL || "http://localhost:3000")
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
      process.env.BETTER_AUTH_URL || "http://localhost:4001",
      "http://localhost:*",
      "http://127.0.0.1:*",
      "https://enj-nine.vercel.app",
      "https://code-alpha-enj-web.vercel.app",
      "https://*.vercel.app",
    ].filter(Boolean),
  ),
);

const baseURL = process.env.BETTER_AUTH_URL || "http://localhost:4001";
const isSecure = baseURL.startsWith("https://");
const authSecret = process.env.BETTER_AUTH_SECRET?.trim();
const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

export const isGoogleOAuthEnabled = Boolean(googleClientId && googleClientSecret);

if (process.env.NODE_ENV === "production" && !authSecret) {
  throw new Error("BETTER_AUTH_SECRET must be set in production");
}

function sanitizeUsernameBase(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned.length >= 3 ? cleaned.slice(0, 22) : `enj_${cleaned || "user"}`;
}

async function generateUniqueUsername(name?: string | null, email?: string | null): Promise<string> {
  const seed = name?.trim() || email?.split("@")[0] || "user";
  const base = sanitizeUsernameBase(seed);

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const suffix = attempt === 0 ? "" : `_${crypto.randomInt(100, 9999)}`;
    const candidate = `${base}${suffix}`.slice(0, 30);
    const existing = await prisma.user.findFirst({
      where: { username: candidate },
      select: { id: true },
    });
    if (!existing) return candidate;
  }

  return `${base.slice(0, 18)}_${Date.now().toString(36).slice(-6)}`;
}

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  emailAndPassword: {
    enabled: true,
    async sendResetPassword({ user, url }) {
      await sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        url,
      });
    },
  },

  ...(isGoogleOAuthEnabled
    ? {
        socialProviders: {
          google: {
            clientId: googleClientId!,
            clientSecret: googleClientSecret!,
          },
        },
      }
    : {}),

  account: {
    storeStateStrategy: "database",
    skipStateCookieCheck: true,
    accountLinking: {
      enabled: true,
      trustedProviders: ["google"],
    },
  },

  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          const existingUsername = (user as Record<string, unknown>).username;
          if (typeof existingUsername === "string" && existingUsername.trim().length >= 3) {
            return {
              data: {
                ...user,
                username: existingUsername.trim().toLowerCase(),
              },
            };
          }
          const username = await generateUniqueUsername(user.name, user.email);
          return {
            data: {
              ...user,
              username,
            },
          };
        },
      },
    },
  },

  user: {
    additionalFields: {
      username: {
        type: "string",
        required: false,
        unique: false,
      },
      bio: {
        type: "string",
        required: false,
      },
    },
  },

  trustedOrigins,
  baseURL,
  secret: authSecret || "dev-only-insecure-secret",

  advanced: {
    useSecureCookies: isSecure,
    /**
     * The frontend and the API are served from different sites
     * (vercel.app vs herokuapp.com), so the browser only sends the session
     * cookie on cross-site fetches when it is SameSite=None.
     * `Secure` is mandatory for SameSite=None.
     */
    defaultCookieAttributes: isSecure
      ? { sameSite: "none", secure: true, httpOnly: true, path: "/" }
      : { sameSite: "lax", httpOnly: true, path: "/" },
  },
});
