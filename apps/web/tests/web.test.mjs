import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const esbuild = require("esbuild");
const here = path.dirname(fileURLToPath(import.meta.url));
const webSrc = path.resolve(here, "../src");

async function loadTsModule(entryRelativePath) {
  const result = await esbuild.build({
    entryPoints: [path.join(webSrc, entryRelativePath)],
    bundle: true,
    write: false,
    format: "esm",
    platform: "browser",
    alias: {
      "@": webSrc,
    },
    define: {
      "import.meta.env": JSON.stringify({ VITE_API_URL: "" }),
    },
  });

  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`;
  return import(dataUrl);
}

// Minimal browser globals for service/client modules
globalThis.window = {
  location: {
    hostname: "enj-nine.vercel.app",
    origin: "https://enj-nine.vercel.app",
  },
};

test("resolveMediaUrl and isVideoMediaUrl classify media accurately", async () => {
  const { resolveMediaUrl, isVideoMediaUrl } = await loadTsModule("lib/resolveMediaUrl.ts");

  assert.equal(resolveMediaUrl(null), "");
  assert.equal(resolveMediaUrl("https://pub-123.r2.dev/a.jpg"), "https://pub-123.r2.dev/a.jpg");
  assert.equal(resolveMediaUrl("/uploads/a.jpg"), "/uploads/a.jpg");

  assert.equal(isVideoMediaUrl("https://pub-123.r2.dev/users/u1/video/clip.mp4"), true);
  assert.equal(isVideoMediaUrl("https://cdn.example.com/clip.webm?v=1"), true);
  // Regression check: image filenames containing "video" must NOT be treated as video
  assert.equal(isVideoMediaUrl("https://pub-123.r2.dev/users/u1/image/video-thumbnail.jpg"), false);
  assert.equal(isVideoMediaUrl("https://images.unsplash.com/photo-123"), false);
});

test("authService, likesService, postsService, and bookmarkService handle API contracts cleanly", async () => {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), method: init?.method || "GET", body: init?.body });

    if (String(url).endsWith("/api/me")) {
      return new Response(JSON.stringify({ status: "ok", user: null, session: null }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (String(url).endsWith("/api/posts/p1/like") && init?.method === "POST") {
      return new Response(JSON.stringify({ status: "success", data: { likesCount: 7, isLiked: true } }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (String(url).endsWith("/api/posts/p1/like") && init?.method === "DELETE") {
      return new Response(JSON.stringify({ status: "success", data: { likesCount: 6, isLiked: false } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (String(url).includes("/api/bookmarks?")) {
      return new Response(
        JSON.stringify({
          status: "success",
          data: [
            {
              id: "p1",
              content: "Saved post",
              mediaUrl: null,
              authorId: "u1",
              createdAt: "2026-11-28T00:00:00.000Z",
              author: { id: "u1", name: "Alice", username: "alice", image: null },
              _count: { comments: 2, likes: 5 },
              isLiked: true,
              isBookmarked: true,
              viewCount: 12,
            },
          ],
          pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    if (String(url).includes("/api/stories/s1/views")) {
      return new Response(
        JSON.stringify({
          status: "success",
          data: [{ id: "u2", name: "Bob", username: "bob", image: null, viewedAt: "2026-11-28T00:00:00.000Z" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (String(url).endsWith("/api/conversations/c1/messages") && init?.method === "POST") {
      const parsed = JSON.parse(String(init.body));
      return new Response(
        JSON.stringify({
          status: "success",
          data: {
            id: "m1",
            content: parsed.content ?? "",
            mediaUrl: parsed.mediaUrl ?? null,
            mediaType: parsed.mediaType ?? null,
            replyToId: parsed.replyToId ?? null,
            expiresAt: parsed.expiresInSeconds ? "2026-11-28T01:00:00.000Z" : null,
            authorId: "u1",
            author: { id: "u1", name: "Alice", username: "alice", image: null },
            read: false,
            createdAt: "2026-11-28T00:00:00.000Z",
          },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } },
      );
    }
    if (String(url).endsWith("/api/conversations/c1/messages/m1") && init?.method === "DELETE") {
      return new Response(null, { status: 204 });
    }
    if (String(url).includes("/api/feed?")) {
      return new Response(
        JSON.stringify({
          status: "success",
          data: [
            {
              id: "r1",
              content: "Clip",
              mediaUrl: "https://pub-123.r2.dev/reel.mp4",
              authorId: "u1",
              createdAt: "2026-11-28T00:00:00.000Z",
              author: { id: "u1", name: "Alice", username: "alice", image: null },
              _count: { comments: 1, likes: 9 },
              isLiked: false,
              isBookmarked: false,
            },
          ],
          pagination: {
            page: 1,
            limit: 5,
            total: 12,
            totalPages: 3,
            hasNextPage: false,
            guestLimited: true,
            previewLimit: 5,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (String(url).endsWith("/api/sidebar")) {
      return new Response(
        JSON.stringify({
          status: "success",
          data: {
            items: [
              {
                key: "messages",
                label: "Messages",
                path: "/messages",
                iconKey: "messages",
                requiresAuth: true,
                badgeCount: 0,
                feature: {
                  iconKey: "messages",
                  title: "Real-Time Direct Messages",
                  subtitle: "Instant chats",
                  description: "Chat with creators.",
                  highlights: ["Media & replies"],
                  ctaLabel: "Join to start messaging",
                },
              },
            ],
            stats: { totalPosts: 20, totalReels: 12, totalCreators: 4, savedCount: 0, unreadMessages: 0 },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (String(url).endsWith("/api/settings") && (!init?.method || init.method === "GET")) {
      return new Response(
        JSON.stringify({
          status: "success",
          data: {
            settings: {
              id: "st1",
              userId: "u1",
              privateAccount: false,
              whoCanMessage: "everyone",
              whoCanComment: "everyone",
              showActivityStatus: true,
              allowMentions: true,
              allowTags: true,
              notifyLikes: true,
              notifyComments: true,
              notifyFollows: true,
              notifyMessages: true,
              notifyMentions: true,
              notifyStories: true,
              quietHoursEnabled: false,
              quietHoursStart: "22:00",
              quietHoursEnd: "07:00",
              autoplayVideos: true,
              dataSaver: false,
            },
            profile: {
              id: "u1",
              name: "Alice",
              username: "alice",
              email: "alice@example.com",
              website: "https://alice.dev",
              location: "Nairobi",
              createdAt: "2026-11-28T00:00:00.000Z",
            },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (String(url).endsWith("/api/settings") && init?.method === "PATCH") {
      const parsed = JSON.parse(String(init.body));
      return new Response(
        JSON.stringify({ status: "success", data: { id: "st1", userId: "u1", ...parsed } }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (String(url).endsWith("/api/settings/blocked")) {
      return new Response(JSON.stringify({ status: "success", data: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (String(url).endsWith("/api/settings/sessions")) {
      return new Response(
        JSON.stringify({
          status: "success",
          data: [{ id: "s1", device: "Chrome on Windows", current: true, createdAt: "2026-11-28T00:00:00.000Z", expiresAt: "2026-12-28T00:00:00.000Z" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (String(url).endsWith("/api/auth-config")) {
      return new Response(
        JSON.stringify({ status: "ok", google: true, passwordResetEmail: true }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (String(url).endsWith("/api/auth/request-password-reset") && init?.method === "POST") {
      return new Response(JSON.stringify({ status: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (String(url).endsWith("/api/auth/reset-password") && init?.method === "POST") {
      return new Response(JSON.stringify({ status: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response("{}", { status: 404 });
  };

  const { authService } = await loadTsModule("services/auth.service.ts");
  const { likesService } = await loadTsModule("services/likes.service.ts");
  const { postsService } = await loadTsModule("services/posts.service.ts");
  const { bookmarkService } = await loadTsModule("services/bookmark.service.ts");
  const { storiesService } = await loadTsModule("services/stories.service.ts");
  const { messagesService } = await loadTsModule("services/messages.service.ts");
  const { feedService } = await loadTsModule("services/feed.service.ts");
  const { settingsService } = await loadTsModule("services/settings.service.ts");

  const user = await authService.getCurrentUser();
  assert.equal(user, null);

  calls.length = 0;
  const liked = await likesService.like("p1");
  assert.deepEqual(liked, { likesCount: 7, isLiked: true });
  // Must complete in 1 HTTP call (no redundant GET /api/posts/p1)
  assert.equal(calls.length, 1);

  calls.length = 0;
  const unliked = await postsService.unlike("p1");
  assert.deepEqual(unliked, { likesCount: 6, isLiked: false });
  assert.equal(calls.length, 1);

  const saved = await bookmarkService.getSaved(1, 20);
  assert.equal(saved.posts.length, 1);
  assert.equal(saved.posts[0].likesCount, 5);
  assert.equal(saved.posts[0].commentsCount, 2);
  assert.equal(saved.posts[0].isBookmarked, true);
  assert.equal(saved.pagination.hasMore, false);

  const viewers = await storiesService.getViews("s1");
  assert.equal(viewers.length, 1);
  assert.equal(viewers[0].username, "bob");

  const sentRich = await messagesService.sendMessage("c1", {
    content: "Check this",
    mediaUrl: "https://pub-123.r2.dev/clip.mp4",
    mediaType: "video",
    replyToId: "m0",
    expiresInSeconds: 300,
  });
  assert.equal(sentRich.mediaType, "video");
  assert.equal(sentRich.replyToId, "m0");
  assert.ok(sentRich.expiresAt);

  await messagesService.deleteMessage("c1", "m1");

  const reelsPreview = await feedService.getPersonalized({ page: 1, limit: 12, filter: "all", media: "only" });
  assert.equal(reelsPreview.posts.length, 1);
  assert.equal(reelsPreview.pagination.guestLimited, true);
  assert.equal(reelsPreview.pagination.previewLimit, 5);
  assert.equal(reelsPreview.pagination.total, 12);

  const sidebar = await feedService.getSidebarConfig();
  assert.equal(sidebar.items[0].key, "messages");
  assert.equal(sidebar.stats.totalReels, 12);

  const settingsBundle = await settingsService.getSettings();
  assert.equal(settingsBundle.profile.website, "https://alice.dev");
  assert.equal(settingsBundle.settings.whoCanMessage, "everyone");

  const updatedSettings = await settingsService.updateSettings({ privateAccount: true });
  assert.equal(updatedSettings.privateAccount, true);

  const blocked = await settingsService.getBlockedUsers();
  assert.deepEqual(blocked, []);

  const sessions = await settingsService.getSessions();
  assert.equal(sessions[0].device, "Chrome on Windows");

  const authCfg = await authService.getAuthConfig();
  assert.equal(authCfg.google, true);
  assert.equal(authCfg.passwordResetEmail, true);
  await authService.requestPasswordReset("alice@example.com");
  await authService.resetPassword("newsecret123", "tok-1");
});

test("guest auth helpers manage return paths, draft posts, and contextual copy", async () => {
  const store = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, String(value)),
    removeItem: (key) => store.delete(key),
  };

  const guestAuth = await loadTsModule("lib/guest-auth.ts");
  assert.ok(guestAuth.AUTH_PROMPT_COPY.like?.title);
  assert.ok(guestAuth.AUTH_PROMPT_COPY.comment?.ctaLabel);
  assert.ok(guestAuth.AUTH_PROMPT_COPY.story?.subtitle);
  assert.ok(guestAuth.AUTH_PROMPT_COPY["reels-limit"]?.ctaLabel);
  assert.ok(guestAuth.AUTH_PROMPT_COPY.sidebar?.title);
  assert.equal(guestAuth.DEFAULT_SIDEBAR_ITEMS.length, 8);
  assert.deepEqual(
    guestAuth.DEFAULT_SIDEBAR_ITEMS.filter((i) => i.requiresAuth).map((i) => i.key),
    ["messages", "saved", "settings", "profile"],
  );

  // Ignores auth routes and empty values
  guestAuth.saveReturnPath("/login");
  assert.equal(guestAuth.consumeReturnPath(), "/");
  guestAuth.saveReturnPath("/signup?ref=test");
  assert.equal(guestAuth.consumeReturnPath(), "/");
  guestAuth.saveReturnPath("");
  assert.equal(guestAuth.consumeReturnPath(), "/");

  // Saves and clears valid return path
  guestAuth.saveReturnPath("/reels?id=abc");
  assert.equal(guestAuth.consumeReturnPath(), "/reels?id=abc");
  assert.equal(guestAuth.consumeReturnPath(), "/");

  // Saves, trims, and clears draft post
  guestAuth.saveGuestDraftPost("   ");
  assert.equal(guestAuth.consumeGuestDraftPost(), "");
  guestAuth.saveGuestDraftPost("  Hello Enj community!  ");
  assert.equal(guestAuth.consumeGuestDraftPost(), "Hello Enj community!");
  assert.equal(guestAuth.consumeGuestDraftPost(), "");
});
