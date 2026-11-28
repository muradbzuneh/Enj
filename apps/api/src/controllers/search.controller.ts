import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { getBlockedUserIds, visiblePostWhere } from "../lib/privacy.js";

export async function searchUsers(req: Request, res: Response) {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 20, 1), 50);
    const page = Math.max(parseInt(req.query.page as string) || 1, 1);
    const skip = (page - 1) * limit;

    if (!q) {
      return res.json({ status: "success", data: [], pagination: { page, limit, total: 0, totalPages: 0 } });
    }

    const currentUser = res.locals.session?.user;
    const blockedIds = Array.from(await getBlockedUserIds(currentUser?.id));

    const userWhere = {
      username: { contains: q, mode: "insensitive" as const },
      ...(blockedIds.length > 0 ? { id: { notIn: blockedIds } } : {}),
    };

    const [users, total] = await Promise.all([
      prisma.user.findMany({
        where: userWhere,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          username: true,
          image: true,
          bio: true,
          _count: { select: { followers: true } },
        },
      }),
      prisma.user.count({
        where: userWhere,
      }),
    ]);

    let followingIds = new Set<string>();
    if (currentUser) {
      const following = await prisma.follow.findMany({
        where: { followerId: currentUser.id },
        select: { followingId: true },
      });
      followingIds = new Set(following.map((f) => f.followingId));
    }

    const data = users.map((u) => ({
      ...u,
      followerCount: u._count.followers,
      isFollowing: followingIds.has(u.id),
    }));

    return res.json({
      status: "success",
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("SEARCH USERS ERROR:", error);
    return res.status(500).json({
      status: "error",
      message: "Unable to search users",
    });
  }
}

export async function searchPostsByHashtag(req: Request, res: Response) {
  try {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 20, 1), 50);
    const page = Math.max(parseInt(req.query.page as string) || 1, 1);
    const skip = (page - 1) * limit;

    if (!q) {
      return res.json({ status: "success", data: [], pagination: { page, limit, total: 0, totalPages: 0 } });
    }

    const tag = q.startsWith("#") ? q.toLowerCase() : `#${q.toLowerCase()}`;
    const currentUser = res.locals.session?.user;

    const where = {
      AND: [
        { hashtags: { some: { tag } } },
        await visiblePostWhere(currentUser?.id),
      ],
    };

    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          author: { select: { id: true, name: true, username: true, image: true } },
          likes: currentUser ? { where: { userId: currentUser.id }, select: { id: true } } : false,
          _count: { select: { comments: true, likes: true } },
        },
      }),
      prisma.post.count({ where }),
    ]);

    const data = posts.map((p) => ({
      ...p,
      isLiked: currentUser ? (p as any).likes?.length > 0 : false,
      likes: undefined,
    }));

    return res.json({
      status: "success",
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error("SEARCH HASHTAG ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to search by hashtag" });
  }
}
