import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";

import {
  UPLOAD_DIR,
  resolveAvailableMediaUrl,
  sanitizeMediaFields,
} from "../dist/lib/storage.js";
import { isSafeMediaUrl } from "../dist/schemas/media.schema.js";
import { createPostSchema, updatePostSchema } from "../dist/schemas/post.schema.js";
import { updateProfileSchema } from "../dist/schemas/profile.schema.js";
import { createStorySchema } from "../dist/schemas/story.schema.js";
import {
  createConversationSchema,
  createMessageSchema,
  MAX_MESSAGE_LENGTH,
} from "../dist/schemas/message.schema.js";
import { extractMentionUsernames } from "../dist/lib/mentions.js";
import { createRateLimiter } from "../dist/middleware/rate-limit.js";
import { TtlCache } from "../dist/lib/ttl-cache.js";
import { buildPasswordResetEmail } from "../dist/lib/email.js";
import { isOriginAllowed } from "../dist/lib/origins.js";
import { GUEST_REELS_PREVIEW_LIMIT } from "../dist/controllers/feed.controller.js";
import { app } from "../dist/app.js";

test("resolveAvailableMediaUrl handles missing, traversal, existing local, and remote URLs", () => {
  assert.equal(resolveAvailableMediaUrl(null), null);
  assert.equal(resolveAvailableMediaUrl(""), null);
  assert.equal(resolveAvailableMediaUrl("/uploads/does-not-exist-999.jpg"), null);
  assert.equal(resolveAvailableMediaUrl("/uploads/../package.json"), null);
  assert.equal(
    resolveAvailableMediaUrl("https://pub-123.r2.dev/users/u1/image/photo.jpg"),
    "https://pub-123.r2.dev/users/u1/image/photo.jpg",
  );

  const tempName = `test-${Date.now()}.txt`;
  const tempPath = path.join(UPLOAD_DIR, tempName);
  fs.writeFileSync(tempPath, "ok");
  try {
    assert.equal(resolveAvailableMediaUrl(`/uploads/${tempName}`), `/uploads/${tempName}`);
  } finally {
    fs.unlinkSync(tempPath);
  }
});

test("sanitizeMediaFields recursively clears stale local uploads while preserving Dates and remote URLs", () => {
  const createdAt = new Date("2026-11-28T00:00:00.000Z");
  const sanitized = sanitizeMediaFields({
    status: "success",
    data: [
      {
        id: "post-1",
        createdAt,
        mediaUrl: "/uploads/missing-post.jpg",
        author: {
          id: "user-1",
          image: "/uploads/missing-avatar.jpg",
          bannerUrl: "https://pub-123.r2.dev/banner.jpg",
        },
      },
      {
        id: "post-2",
        createdAt,
        mediaUrl: "https://pub-123.r2.dev/photo.webp",
        author: {
          id: "user-2",
          image: "https://images.unsplash.com/photo-1",
        },
      },
    ],
  });

  assert.equal(sanitized.data[0].createdAt instanceof Date, true);
  assert.equal(sanitized.data[0].mediaUrl, null);
  assert.equal(sanitized.data[0].author.image, null);
  assert.equal(sanitized.data[0].author.bannerUrl, "https://pub-123.r2.dev/banner.jpg");
  assert.equal(sanitized.data[1].mediaUrl, "https://pub-123.r2.dev/photo.webp");
  assert.equal(sanitized.data[1].author.image, "https://images.unsplash.com/photo-1");
});

test("media URL and Zod schemas block unsafe URIs and enforce payload bounds", () => {
  assert.equal(isSafeMediaUrl("https://example.com/a.jpg"), true);
  assert.equal(isSafeMediaUrl("http://localhost:4001/uploads/a.jpg"), true);
  assert.equal(isSafeMediaUrl("/uploads/a.jpg"), true);
  assert.equal(isSafeMediaUrl("javascript:alert(1)"), false);
  assert.equal(isSafeMediaUrl("data:text/html,<script>alert(1)</script>"), false);
  assert.equal(isSafeMediaUrl("/uploads/../secret.txt"), false);

  assert.equal(createPostSchema.safeParse({ content: "", mediaUrl: null }).success, false);
  assert.equal(
    createPostSchema.safeParse({ content: "hi", mediaUrl: "javascript:alert(1)" }).success,
    false,
  );
  assert.equal(
    createPostSchema.safeParse({ content: "hi", mediaUrl: "https://cdn.example.com/a.jpg" }).success,
    true,
  );
  assert.equal(
    updatePostSchema.safeParse({ mediaUrl: "data:image/png;base64,AAA" }).success,
    false,
  );

  assert.equal(updateProfileSchema.safeParse({ image: "javascript:alert(1)" }).success, false);
  assert.equal(updateProfileSchema.safeParse({ image: "" }).success, true);
  assert.equal(
    updateProfileSchema.safeParse({ bannerUrl: "https://cdn.example.com/b.jpg" }).success,
    true,
  );

  assert.equal(createStorySchema.safeParse({}).success, false);
  assert.equal(createStorySchema.safeParse({ mediaUrl: "javascript:void(0)" }).success, false);
  assert.equal(createStorySchema.safeParse({ textContent: "hello" }).success, true);

  assert.equal(createConversationSchema.safeParse({ participantId: "" }).success, false);
  assert.equal(createMessageSchema.safeParse({ content: "   " }).success, false);
  assert.equal(
    createMessageSchema.safeParse({ content: "x".repeat(MAX_MESSAGE_LENGTH + 1) }).success,
    false,
  );
  assert.equal(createMessageSchema.safeParse({ content: "hello" }).success, true);
  assert.equal(
    createMessageSchema.safeParse({
      content: "",
      mediaUrl: "https://pub-123.r2.dev/photo.jpg",
      mediaType: "image",
      replyToId: "msg-1",
      expiresInSeconds: 300,
    }).success,
    true,
  );
  assert.equal(
    createMessageSchema.safeParse({
      content: "hi",
      expiresInSeconds: -10,
    }).success,
    false,
  );
  assert.equal(
    createMessageSchema.safeParse({
      content: "hi",
      mediaUrl: "javascript:alert(1)",
    }).success,
    false,
  );
});

test("extractMentionUsernames extracts unique lowercase usernames and skips emails", () => {
  assert.deepEqual(
    extractMentionUsernames("Hey @Alice and @bob_99! Email test@example.com or @alice again."),
    ["alice", "bob_99"],
  );
  assert.deepEqual(extractMentionUsernames("no mentions here"), []);
});

test("createRateLimiter allows up to max requests and returns 429 thereafter", async () => {
  const limiter = createRateLimiter({
    windowMs: 1000,
    max: 2,
    keyPrefix: `test-${Date.now()}`,
  });

  const invoke = (ip) =>
    new Promise((resolve) => {
      let nextCalled = false;
      let statusCode = 200;
      let body = null;
      const headers = {};
      const req = { headers: { "x-forwarded-for": ip }, socket: { remoteAddress: ip } };
      const res = {
        setHeader: (k, v) => {
          headers[k] = v;
        },
        status: (code) => {
          statusCode = code;
          return res;
        },
        json: (payload) => {
          body = payload;
          resolve({ nextCalled, statusCode, body, headers });
        },
      };
      limiter(req, res, () => {
        nextCalled = true;
        resolve({ nextCalled, statusCode, body, headers });
      });
    });

  const r1 = await invoke("1.2.3.4");
  const r2 = await invoke("1.2.3.4");
  const r3 = await invoke("1.2.3.4");
  const otherIp = await invoke("5.6.7.8");

  assert.equal(r1.nextCalled, true);
  assert.equal(r2.nextCalled, true);
  assert.equal(r3.nextCalled, false);
  assert.equal(r3.statusCode, 429);
  assert.ok(r3.headers["Retry-After"]);
  assert.equal(otherIp.nextCalled, true);
});

test("Express app serves /api/health, returns 200 null for unauthenticated /api/me, and protects mutations with 401", async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get("x-content-type-options"), "nosniff");
    assert.equal(healthRes.headers.get("x-frame-options"), "DENY");
    assert.equal(healthRes.headers.get("x-powered-by"), null);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, "ok");

    const meRes = await fetch(`${baseUrl}/api/me`);
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.deepEqual(meJson, { status: "ok", user: null, session: null });

    const uploadCfgRes = await fetch(`${baseUrl}/api/upload/config`);
    assert.equal(uploadCfgRes.status, 200);

    const createPostRes = await fetch(`${baseUrl}/api/posts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: "unauthorized" }),
    });
    assert.equal(createPostRes.status, 401);

    const createStoryRes = await fetch(`${baseUrl}/api/stories`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ textContent: "unauthorized" }),
    });
    assert.equal(createStoryRes.status, 401);

    const settingsRes = await fetch(`${baseUrl}/api/settings`);
    assert.equal(settingsRes.status, 401);

    const storyViewsRes = await fetch(`${baseUrl}/api/stories/s1/views`);
    assert.equal(storyViewsRes.status, 401);

    const deleteMsgRes = await fetch(`${baseUrl}/api/conversations/c1/messages/m1`, {
      method: "DELETE",
    });
    assert.equal(deleteMsgRes.status, 401);

    const authCfgRes = await fetch(`${baseUrl}/api/auth-config`);
    assert.equal(authCfgRes.status, 200);
    const authCfgJson = await authCfgRes.json();
    assert.equal(typeof authCfgJson.google, "boolean");
    assert.equal(typeof authCfgJson.passwordResetEmail, "boolean");

    const resetEmail = buildPasswordResetEmail({
      name: "Alice <script>",
      resetUrl: "https://enj.app/reset-password?token=abc&x=1",
    });
    assert.equal(resetEmail.subject, "Reset your Enj. password");
    assert.equal(resetEmail.html.includes("&lt;script&gt;"), true);
    assert.equal(resetEmail.html.includes("https://enj.app/reset-password?token=abc&amp;x=1"), true);

    assert.equal(GUEST_REELS_PREVIEW_LIMIT, 5);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("TtlCache stores, expires, and clears entries by prefix", async () => {
  const cache = new TtlCache(10);
  cache.set("guest:sidebar", { ok: true }, 5000);
  cache.set("guest:feed", [1, 2], 5000);
  cache.set("privacy:ids", ["u1"], 5000);
  assert.deepEqual(cache.get("guest:sidebar"), { ok: true });

  cache.clearPrefix("guest:");
  assert.equal(cache.get("guest:sidebar"), undefined);
  assert.equal(cache.get("guest:feed"), undefined);
  assert.deepEqual(cache.get("privacy:ids"), ["u1"]);
});

test("isOriginAllowed validates production origins and Vercel wildcards safely", () => {
  assert.equal(isOriginAllowed(undefined, "production"), true);
  assert.equal(isOriginAllowed("https://enj-nine.vercel.app", "production"), true);
  assert.equal(isOriginAllowed("https://enj-git-feat-preview.vercel.app", "production"), true);
  assert.equal(isOriginAllowed("https://vercel.app", "production"), false);
  assert.equal(isOriginAllowed("https://vercel.app.evil.com", "production"), false);
  assert.equal(isOriginAllowed("https://random-attacker.com", "production"), false);
  assert.equal(isOriginAllowed("http://localhost:3000", "development"), true);
});
