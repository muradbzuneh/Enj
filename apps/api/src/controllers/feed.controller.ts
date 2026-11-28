import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { attachFollowState } from "../lib/follow-state.js";
import { visiblePostWhere } from "../lib/privacy.js";
import { resolveAvailableMediaUrl } from "../lib/storage.js";
import { feedQuerySchema } from "../schemas/post.schema.js";

export async function getPersonalizedFeed(
  req: Request,
  res: Response,
) {
  try {
    const currentUser = res.locals.session?.user;

    const parsed = feedQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        status: "error",
        message: "Invalid pagination parameters",
        errors: parsed.error.flatten(),
      });
    }

    const { page, limit, filter, media } = parsed.data;
    const skip = (page - 1) * limit;

    /**
     * "For You" (filter=all) always returns every post on the platform so a
     * brand new account immediately sees the existing community content.
     *
     * "Following" (filter=following) is restricted to the people the user
     * follows plus their own posts.
     */
    let authorIds: string[] | undefined = undefined;

    if (filter === "following") {
      if (!currentUser) {
        return res.json({
          status: "success",
          data: [],
          pagination: {
            page,
            limit,
            total: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: false,
          },
        });
      }

      const following = await prisma.follow.findMany({
        where: { followerId: currentUser.id },
        select: { followingId: true },
      });

      authorIds = [currentUser.id, ...following.map((f) => f.followingId)];
    }

    const where = {
      AND: [
        {
          ...(authorIds ? { authorId: { in: authorIds } } : {}),
          ...(media === "only" ? { mediaUrl: { not: null } } : {}),
        },
        // Private accounts and blocks are enforced on every feed request.
        await visiblePostWhere(currentUser?.id),
      ],
    };

    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where,
        orderBy: {
          createdAt: "desc",
        },
        skip,
        take: limit,
        include: {
          author: {
            select: {
              id: true,
              name: true,
              username: true,
              image: true,
            },
          },
          likes: currentUser
            ? { where: { userId: currentUser.id }, select: { id: true } }
            : false,
          bookmarks: currentUser
            ? { where: { userId: currentUser.id }, select: { id: true } }
            : false,
          _count: {
            select: {
              comments: true,
              likes: true,
            },
          },
        },
      }),

      prisma.post.count({
        where,
      }),
    ]);

    const visiblePosts =
      media === "only"
        ? posts.filter((p) => Boolean(resolveAvailableMediaUrl(p.mediaUrl)))
        : posts;

    const data = await attachFollowState(
      visiblePosts.map((p) => ({
        ...p,
        isLiked: currentUser ? (p as any).likes?.length > 0 : false,
        isBookmarked: currentUser ? (p as any).bookmarks?.length > 0 : false,
        likes: undefined,
        bookmarks: undefined,
      })),
      currentUser?.id,
    );

    const totalPages = Math.ceil(total / limit);

    return res.json({
      status: "success",
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    console.error("GET PERSONALIZED FEED ERROR:", error);

    return res.status(500).json({
      status: "error",
      message: "Unable to fetch personalized feed",
    });
  }
}
