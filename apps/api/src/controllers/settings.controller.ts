import type { Request, Response } from "express";

import { auth } from "../lib/auth.js";
import { prisma } from "../lib/prisma.js";
import { deleteStoredObject } from "../lib/storage.js";
import { toHeaders } from "../lib/session.js";
import { ensureUserSettings } from "../lib/settings.js";
import { invalidatePrivacyCache } from "../lib/privacy.js";

/**
 * Full settings payload for the signed-in user. Includes the fields the
 * settings screen needs to render the account section (email, username).
 */
export async function getSettings(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;

    const [settings, account, accounts] = await Promise.all([
      ensureUserSettings(user.id),
      prisma.user.findUnique({
        where: { id: user.id },
        select: {
          id: true,
          name: true,
          username: true,
          email: true,
          image: true,
          bannerUrl: true,
          website: true,
          location: true,
          createdAt: true,
        },
      }),
      prisma.account.findMany({
        where: { userId: user.id },
        select: { providerId: true },
      }),
    ]);

    const providers = accounts.map((a) => a.providerId);

    return res.json({
      status: "success",
      data: {
        settings,
        profile: account,
        authMethods: {
          hasPassword: providers.includes("credential"),
          hasGoogle: providers.includes("google"),
          providers,
        },
      },
    });
  } catch (error) {
    console.error("GET SETTINGS ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to load settings" });
  }
}

export async function updateSettings(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;

    const settings = await prisma.userSettings.upsert({
      where: { userId: user.id },
      update: req.body,
      create: { userId: user.id, ...req.body },
    });

    invalidatePrivacyCache();

    return res.json({ status: "success", data: settings });
  } catch (error) {
    console.error("UPDATE SETTINGS ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to save settings" });
  }
}

/* -------------------------------------------------------------------------- */
/* Blocked accounts                                                           */
/* -------------------------------------------------------------------------- */

export async function getBlockedUsers(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;

    const blocks = await prisma.block.findMany({
      where: { blockerId: user.id },
      orderBy: { createdAt: "desc" },
      include: {
        blocked: {
          select: { id: true, name: true, username: true, image: true, bio: true },
        },
      },
    });

    return res.json({
      status: "success",
      data: blocks.map((block) => ({
        id: block.id,
        createdAt: block.createdAt,
        user: block.blocked,
      })),
    });
  } catch (error) {
    console.error("GET BLOCKED USERS ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to load blocked accounts" });
  }
}

export async function blockUser(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;
    const targetId = String(req.params.userId ?? "");

    if (!targetId || targetId === user.id) {
      return res.status(400).json({ status: "error", message: "Invalid account" });
    }

    const target = await prisma.user.findUnique({
      where: { id: targetId },
      select: { id: true },
    });

    if (!target) {
      return res.status(404).json({ status: "error", message: "Account not found" });
    }

    await prisma.block.upsert({
      where: { blockerId_blockedId: { blockerId: user.id, blockedId: targetId } },
      update: {},
      create: { blockerId: user.id, blockedId: targetId },
    });

    // Blocking also breaks the follow relationship in both directions.
    await prisma.follow.deleteMany({
      where: {
        OR: [
          { followerId: user.id, followingId: targetId },
          { followerId: targetId, followingId: user.id },
        ],
      },
    });

    return res.status(201).json({ status: "success", data: { blockedUserId: targetId } });
  } catch (error) {
    console.error("BLOCK USER ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to block account" });
  }
}

export async function unblockUser(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;
    const targetId = String(req.params.userId ?? "");

    await prisma.block.deleteMany({
      where: { blockerId: user.id, blockedId: targetId },
    });

    return res.status(204).send();
  } catch (error) {
    console.error("UNBLOCK USER ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to unblock account" });
  }
}

/* -------------------------------------------------------------------------- */
/* Security                                                                   */
/* -------------------------------------------------------------------------- */

function describeDevice(userAgent: string | null): string {
  if (!userAgent) return "Unknown device";

  const browser = /Edg\//.test(userAgent)
    ? "Edge"
    : /Chrome\//.test(userAgent)
      ? "Chrome"
      : /Safari\//.test(userAgent)
        ? "Safari"
        : /Firefox\//.test(userAgent)
          ? "Firefox"
          : "Browser";

  const os = /Windows/.test(userAgent)
    ? "Windows"
    : /iPhone|iPad/.test(userAgent)
      ? "iOS"
      : /Android/.test(userAgent)
        ? "Android"
        : /Mac OS X/.test(userAgent)
          ? "macOS"
          : /Linux/.test(userAgent)
            ? "Linux"
            : "";

  return os ? `${browser} on ${os}` : browser;
}

export async function getSessions(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;
    const currentSessionId = res.locals.session.session?.id;

    const sessions = await prisma.session.findMany({
      where: { userId: user.id, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
    });

    return res.json({
      status: "success",
      data: sessions.map((session) => ({
        id: session.id,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
        device: describeDevice(session.userAgent),
        current: session.id === currentSessionId,
      })),
    });
  } catch (error) {
    console.error("GET SESSIONS ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to load sessions" });
  }
}

export async function revokeSession(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;
    const sessionId = String(req.params.id ?? "");

    await prisma.session.deleteMany({
      where: { id: sessionId, userId: user.id },
    });

    return res.status(204).send();
  } catch (error) {
    console.error("REVOKE SESSION ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to revoke session" });
  }
}

export async function revokeOtherSessions(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;
    const currentSessionId = res.locals.session.session?.id;

    const result = await prisma.session.deleteMany({
      where: {
        userId: user.id,
        ...(currentSessionId ? { id: { not: currentSessionId } } : {}),
      },
    });

    return res.json({ status: "success", data: { revoked: result.count } });
  } catch (error) {
    console.error("REVOKE OTHER SESSIONS ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to revoke sessions" });
  }
}

export async function changePassword(req: Request, res: Response) {
  try {
    const { currentPassword, newPassword, revokeOtherSessions: revokeOthers } = req.body;

    await auth.api.changePassword({
      body: {
        currentPassword,
        newPassword,
        revokeOtherSessions: Boolean(revokeOthers),
      },
      headers: toHeaders(req),
    });

    return res.json({ status: "success", message: "Password updated" });
  } catch (error: any) {
    console.error("CHANGE PASSWORD ERROR:", error?.message || error);

    const status = typeof error?.statusCode === "number" ? error.statusCode : 400;
    return res.status(status).json({
      status: "error",
      message: error?.body?.message || error?.message || "Unable to change password",
    });
  }
}

/* -------------------------------------------------------------------------- */
/* Data & account                                                             */
/* -------------------------------------------------------------------------- */

export async function exportData(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;

    const [account, settings, posts, comments, likes, bookmarks, followers, following, stories] =
      await Promise.all([
        prisma.user.findUnique({
          where: { id: user.id },
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            bio: true,
            image: true,
            bannerUrl: true,
            website: true,
            location: true,
            createdAt: true,
          },
        }),
        ensureUserSettings(user.id),
        prisma.post.findMany({
          where: { authorId: user.id },
          orderBy: { createdAt: "desc" },
          select: { id: true, content: true, mediaUrl: true, viewCount: true, createdAt: true },
        }),
        prisma.comment.findMany({
          where: { authorId: user.id },
          orderBy: { createdAt: "desc" },
          select: { id: true, content: true, postId: true, createdAt: true },
        }),
        prisma.like.findMany({
          where: { userId: user.id },
          select: { postId: true, createdAt: true },
        }),
        prisma.bookmark.findMany({
          where: { userId: user.id },
          select: { postId: true, createdAt: true },
        }),
        prisma.follow.findMany({
          where: { followingId: user.id },
          select: { follower: { select: { username: true, name: true } }, createdAt: true },
        }),
        prisma.follow.findMany({
          where: { followerId: user.id },
          select: { following: { select: { username: true, name: true } }, createdAt: true },
        }),
        prisma.story.findMany({
          where: { authorId: user.id },
          select: { id: true, textContent: true, mediaUrl: true, createdAt: true, expiresAt: true },
        }),
      ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      profile: account,
      settings,
      posts,
      comments,
      likes,
      bookmarks,
      stories,
      followers: followers.map((f) => ({ ...f.follower, followedAt: f.createdAt })),
      following: following.map((f) => ({ ...f.following, followedAt: f.createdAt })),
    };

    const filename = `enj-${account?.username || user.id}-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;

    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(JSON.stringify(payload, null, 2));
  } catch (error) {
    console.error("EXPORT DATA ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to export your data" });
  }
}

export async function deleteAccount(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;
    const { password } = req.body;

    const account = await prisma.account.findFirst({
      where: { userId: user.id, providerId: "credential" },
      select: { id: true, password: true },
    });

    // Credential accounts must confirm the password before anything is lost.
    if (account?.password) {
      if (!password) {
        return res
          .status(400)
          .json({ status: "error", message: "Password is required to delete your account" });
      }

      try {
        await auth.api.verifyPassword({
          body: { password },
          headers: toHeaders(req),
        });
      } catch {
        return res.status(401).json({ status: "error", message: "Incorrect password" });
      }
    }

    // The rows cascade from the user, but the objects in R2 do not - delete
    // them first so deleting an account never leaves media behind.
    const assets = await prisma.mediaAsset.findMany({
      where: { userId: user.id },
      select: { key: true },
    });

    for (const asset of assets) {
      await deleteStoredObject(asset.key);
    }

    // All relations cascade from the user row (posts, messages, sessions...).
    await prisma.user.delete({ where: { id: user.id } });

    return res.status(204).send();
  } catch (error) {
    console.error("DELETE ACCOUNT ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to delete your account" });
  }
}
