import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { releaseMediaByUrl } from "../lib/media-assets.js";
import { canViewUserContent, getBlockedUserIds, getHiddenAuthorIds } from "../lib/privacy.js";

const STORY_TTL_HOURS = 24;

/**
 * Stories disappear after 24 hours, but the row (and its R2 object) used to
 * linger forever. This removes expired rows and frees their media. It runs in
 * the background on reads, capped per call so it never slows a request down.
 */
async function purgeExpiredStories() {
  try {
    const expired = await prisma.story.findMany({
      where: { expiresAt: { lt: new Date() } },
      select: { id: true, authorId: true, mediaUrl: true },
      take: 50,
    });

    if (expired.length === 0) return;

    await prisma.story.deleteMany({
      where: { id: { in: expired.map((story) => story.id) } },
    });

    for (const story of expired) {
      await releaseMediaByUrl(story.mediaUrl, story.authorId);
    }
  } catch (error) {
    console.error("PURGE STORIES ERROR:", error);
  }
}

export async function getStories(req: Request, res: Response) {
  try {
    void purgeExpiredStories();

    const currentUser = res.locals.session?.user;
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() - STORY_TTL_HOURS);
    const hiddenAuthorIds = Array.from(await getHiddenAuthorIds(currentUser?.id));

    const stories = await prisma.story.findMany({
      where: {
        createdAt: { gte: expiresAt },
        ...(hiddenAuthorIds.length > 0 ? { authorId: { notIn: hiddenAuthorIds } } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        author: {
          select: { id: true, name: true, username: true, image: true },
        },
        views: currentUser
          ? { where: { userId: currentUser.id }, select: { id: true } }
          : false,
        _count: {
          select: { views: true },
        },
      },
    });

    const data = stories.map((s) => ({
      id: s.id,
      authorId: s.authorId,
      author: s.author,
      content: s.content,
      mediaUrl: s.mediaUrl,
      gradient: s.gradient,
      moodEmoji: s.moodEmoji,
      createdAt: s.createdAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
      isViewed: currentUser ? (s as any).views.length > 0 : false,
      viewCount: s._count.views,
    }));

    return res.json({ status: "success", data });
  } catch (error) {
    console.error("GET STORIES ERROR:", error);
    return res.status(500).json({
      status: "error",
      message: "Unable to fetch stories",
    });
  }
}

export async function createStory(req: Request, res: Response) {
  try {
    const currentUser = res.locals.session.user;
    const { textContent, mediaUrl, gradient, moodEmoji } = req.body;

    if (!textContent && !mediaUrl) {
      return res.status(400).json({
        status: "error",
        message: "Story must have text or media content",
      });
    }

    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + STORY_TTL_HOURS);

    const story = await prisma.story.create({
      data: {
        authorId: currentUser.id,
        content: textContent || null,
        mediaUrl: mediaUrl || null,
        gradient: gradient || "from-[#FF3366] via-[#FF5E7E] to-[#FFAA00]",
        moodEmoji: moodEmoji || null,
        expiresAt,
      },
      include: {
        author: {
          select: { id: true, name: true, username: true, image: true },
        },
      },
    });

    return res.status(201).json({
      status: "success",
      data: {
        id: story.id,
        authorId: story.authorId,
        author: story.author,
        content: story.content,
        mediaUrl: story.mediaUrl,
        gradient: story.gradient,
        moodEmoji: story.moodEmoji,
        createdAt: story.createdAt.toISOString(),
        expiresAt: story.expiresAt.toISOString(),
        isViewed: false,
      },
    });
  } catch (error) {
    console.error("CREATE STORY ERROR:", error);
    return res.status(500).json({
      status: "error",
      message: "Unable to create story",
    });
  }
}

export async function markStoryViewed(req: Request, res: Response) {
  try {
    const currentUser = res.locals.session?.user;
    const storyId = req.params.storyId as string;

    if (!currentUser) {
      return res.status(401).json({
        status: "error",
        message: "Authentication required",
      });
    }

    const story = await prisma.story.findUnique({
      where: { id: storyId },
      select: { id: true, authorId: true },
    });

    if (!story || !(await canViewUserContent(currentUser.id, story.authorId))) {
      return res.status(404).json({
        status: "error",
        message: "Story not found",
      });
    }

    await prisma.storyView.upsert({
      where: {
        storyId_userId: { storyId, userId: currentUser.id },
      },
      create: { storyId, userId: currentUser.id },
      update: {},
    });

    return res.json({ status: "success" });
  } catch (error) {
    console.error("MARK STORY VIEWED ERROR:", error);
    return res.status(500).json({
      status: "error",
      message: "Unable to mark story as viewed",
    });
  }
}

export async function getStoryViewers(req: Request, res: Response) {
  try {
    const currentUser = res.locals.session.user;
    const storyId = req.params.storyId as string;

    const story = await prisma.story.findUnique({
      where: { id: storyId },
      select: { id: true, authorId: true },
    });

    if (!story) {
      return res.status(404).json({ status: "error", message: "Story not found" });
    }

    if (story.authorId !== currentUser.id) {
      return res.status(403).json({ status: "error", message: "Only the story author can see viewers" });
    }

    const blockedIds = Array.from(await getBlockedUserIds(currentUser.id));

    const views = await prisma.storyView.findMany({
      where: {
        storyId,
        userId: { notIn: [currentUser.id, ...blockedIds] },
      },
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: { id: true, name: true, username: true, image: true },
        },
      },
    });

    return res.json({
      status: "success",
      data: views.map((v) => ({
        ...v.user,
        viewedAt: v.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("GET STORY VIEWERS ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to fetch story viewers" });
  }
}

export async function deleteStory(req: Request, res: Response) {
  try {
    const currentUser = res.locals.session.user;
    const storyId = req.params.storyId as string;

    const story = await prisma.story.findUnique({
      where: { id: storyId },
      select: { id: true, authorId: true, mediaUrl: true },
    });

    if (!story) {
      return res.status(404).json({
        status: "error",
        message: "Story not found",
      });
    }

    if (story.authorId !== currentUser.id) {
      return res.status(403).json({
        status: "error",
        message: "You can only delete your own stories",
      });
    }

    await prisma.story.delete({ where: { id: storyId } });

    // Remove the uploaded photo/video from R2 as well.
    await releaseMediaByUrl(story.mediaUrl, currentUser.id);

    return res.status(204).send();
  } catch (error) {
    console.error("DELETE STORY ERROR:", error);
    return res.status(500).json({
      status: "error",
      message: "Unable to delete story",
    });
  }
}
