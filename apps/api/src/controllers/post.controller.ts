import type { Request, Response } from "express";

import { prisma } from "../lib/prisma.js";
import { attachFollowState } from "../lib/follow-state.js";
import { releaseMediaByUrl } from "../lib/media-assets.js";
import { canViewUserContent, getBlockedUserIds, visiblePostWhere } from "../lib/privacy.js";
import { apiCache } from "../lib/ttl-cache.js";
import { getClientIp } from "../middleware/rate-limit.js";
import { notifyMentionedUsers } from "../lib/mentions.js";
import { emitNewPostToFollowers } from "../lib/socket.js";
import { extractAndSaveHashtags, removeHashtags } from "../lib/hashtags.js";
import {
  feedQuerySchema,
  postIdSchema,
} from "../schemas/post.schema.js";

export async function createPost(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;

    const content = req.body.content || "";
    const mediaUrl = req.body.mediaUrl || null;

    const post = await prisma.post.create({
      data: {
        content,
        mediaUrl,
        authorId: user.id,
      },

      include: {
        author: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            image: true,
          },
        },

        _count: {
          select: {
            comments: true,
            likes: true,
          },
        },
      },
    });

    if (content) {
      await extractAndSaveHashtags(post.id, content);
      await notifyMentionedUsers({
        text: content,
        actorId: user.id,
        actorName: user.name || user.username || "Someone",
        postId: post.id,
        contextLabel: "post",
      });
    }

    // Live feed update: the followers of the author get a "new post" event
    // so their feed can show a banner instead of silently changing.
    await emitNewPostToFollowers({
      id: post.id,
      content: post.content,
      mediaUrl: post.mediaUrl,
      authorId: post.authorId,
      createdAt: post.createdAt,
      author: {
        id: post.author.id,
        name: post.author.name,
        username: post.author.username,
        image: post.author.image,
      },
    });

    apiCache.clearPrefix("guest:");
    apiCache.clearPrefix("sidebar:");

    return res.status(201).json({
      status: "success",
      data: post,
    });
  } catch (error) {
    console.error("CREATE POST ERROR:", error);

    return res.status(500).json({
      status: "error",
      message: "Unable to create post",
    });
  }
}

export async function getPosts(req: Request, res: Response) {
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

    const { page, limit, author } = parsed.data;

    const skip = (page - 1) * limit;

    // Resolve the author filter (id or username) into a user id.
    let authorId: string | undefined;
    if (author) {
      const target = await prisma.user.findFirst({
        where: {
          OR: [{ id: author }, { username: author.toLowerCase() }],
        },
        select: { id: true },
      });
      authorId = target?.id;
    }

    const where = {
      AND: [
        authorId ? { authorId } : {},
        // Private accounts stay visible only to their followers.
        await visiblePostWhere(currentUser?.id),
      ],
    };

    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where,
        skip,
        take: limit,

        orderBy: {
          createdAt: "desc",
        },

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

    const data = await attachFollowState(
      posts.map((p) => ({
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
    console.error("GET POSTS ERROR:", error);

    return res.status(500).json({
      status: "error",
      message: "Unable to fetch posts",
    });
  }
}

export async function getPostById(req: Request, res: Response) {
  try {
    const currentUser = res.locals.session?.user;
    const parsed = postIdSchema.safeParse(req.params);

    if (!parsed.success) {
      return res.status(400).json({
        status: "error",
        message: "Invalid post id",
      });
    }

    const post = await prisma.post.findUnique({
      where: {
        id: parsed.data.id,
      },

      include: {
        author: {
          select: {
            id: true,
            name: true,
            username: true,
            image: true,
          },
        },

        comments: {
          orderBy: {
            createdAt: "desc",
          },

          include: {
            author: {
              select: {
                id: true,
                name: true,
                username: true,
                image: true,
              },
            },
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
    });

    if (!post || !(await canViewUserContent(currentUser?.id, post.authorId))) {
      return res.status(404).json({
        status: "error",
        message: "Post not found",
      });
    }

    const blockedIds = await getBlockedUserIds(currentUser?.id);
    const visibleComments = blockedIds.size
      ? post.comments.filter((c) => !blockedIds.has(c.authorId))
      : post.comments;

    const isLiked = currentUser ? (post as any).likes?.length > 0 : false;
    const isBookmarked = currentUser ? (post as any).bookmarks?.length > 0 : false;

    return res.json({
      status: "success",
      data: {
        ...post,
        comments: visibleComments,
        likes: undefined,
        bookmarks: undefined,
        isLiked,
        isBookmarked,
      },
    });
  } catch (error) {
    console.error("GET POST ERROR:", error);

    return res.status(500).json({
      status: "error",
      message: "Unable to fetch post",
    });
  }
}

export async function updatePost(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;

    const parsed = postIdSchema.safeParse(req.params);

    if (!parsed.success) {
      return res.status(400).json({
        status: "error",
        message: "Invalid post id",
      });
    }

    const post = await prisma.post.findUnique({
      where: {
        id: parsed.data.id,
      },

      select: {
        id: true,
        authorId: true,
        mediaUrl: true,
      },
    });

    if (!post) {
      return res.status(404).json({
        status: "error",
        message: "Post not found",
      });
    }

    if (post.authorId !== user.id) {
      return res.status(403).json({
        status: "error",
        message: "You are not allowed to update this post",
      });
    }

    const updatedPost = await prisma.post.update({
      where: {
        id: post.id,
      },

      data: {
        content: req.body.content !== undefined ? req.body.content : undefined,
        mediaUrl: req.body.mediaUrl !== undefined ? req.body.mediaUrl : undefined,
      },

      include: {
        author: {
          select: {
            id: true,
            name: true,
            username: true,
            image: true,
          },
        },

        _count: {
          select: {
            comments: true,
            likes: true,
          },
        },
      },
    });

    await removeHashtags(post.id);
    if (updatedPost.content) {
      await extractAndSaveHashtags(post.id, updatedPost.content);
    }

    // Replacing or removing the media also removes the old object from R2.
    if (post.mediaUrl && post.mediaUrl !== updatedPost.mediaUrl) {
      await releaseMediaByUrl(post.mediaUrl, user.id);
    }

    return res.json({
      status: "success",
      data: updatedPost,
    });
  } catch (error) {
    console.error("UPDATE POST ERROR:", error);

    return res.status(500).json({
      status: "error",
      message: "Unable to update post",
    });
  }
}

export async function deletePost(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;

    const parsed = postIdSchema.safeParse(req.params);

    if (!parsed.success) {
      return res.status(400).json({
        status: "error",
        message: "Invalid post id",
      });
    }

    const post = await prisma.post.findUnique({
      where: {
        id: parsed.data.id,
      },

      select: {
        id: true,
        authorId: true,
        mediaUrl: true,
      },
    });

    if (!post) {
      return res.status(404).json({
        status: "error",
        message: "Post not found",
      });
    }

    if (post.authorId !== user.id) {
      return res.status(403).json({
        status: "error",
        message: "You are not allowed to delete this post",
      });
    }

    await removeHashtags(post.id);
    await prisma.post.delete({
      where: {
        id: post.id,
      },
    });

    // Free the R2 object as well - the post that referenced it is gone.
    await releaseMediaByUrl(post.mediaUrl, user.id);

    return res.status(204).send();
  } catch (error) {
    console.error("DELETE POST ERROR:", error);

    return res.status(500).json({
      status: "error",
      message: "Unable to delete post",
    });
  }
}

const VIEW_DEDUPE_TTL_MS = 60_000;
const recentPostViews = new Map<string, number>();

setInterval(() => {
  const now = Date.now();
  for (const [key, expiresAt] of recentPostViews) {
    if (expiresAt <= now) recentPostViews.delete(key);
  }
}, 60_000).unref?.();

/**
 * Registers a view on a post.
 *
 * The client calls this once when the post becomes visible, so the counter
 * reflects real views instead of list requests. Viewing your own post or
 * repeating view requests within 60 seconds does not increment the count.
 */
export async function registerPostView(req: Request, res: Response) {
  try {
    const postId = req.params.id as string;
    const currentUser = res.locals.session?.user;

    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: { id: true, authorId: true, viewCount: true },
    });

    if (!post || !(await canViewUserContent(currentUser?.id, post.authorId))) {
      return res.status(404).json({ status: "error", message: "Post not found" });
    }

    if (post.authorId === currentUser?.id) {
      return res.json({
        status: "success",
        data: { viewCount: post.viewCount },
      });
    }

    const viewerKey = `${currentUser?.id || getClientIp(req)}:${postId}`;
    const now = Date.now();
    const existingExpiry = recentPostViews.get(viewerKey);
    if (existingExpiry && existingExpiry > now) {
      return res.json({
        status: "success",
        data: { viewCount: post.viewCount },
      });
    }
    recentPostViews.set(viewerKey, now + VIEW_DEDUPE_TTL_MS);

    const updated = await prisma.post.update({
      where: { id: postId },
      data: { viewCount: { increment: 1 } },
      select: { viewCount: true },
    });

    return res.json({
      status: "success",
      data: { viewCount: updated.viewCount },
    });
  } catch (error) {
    console.error("REGISTER POST VIEW ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to register view" });
  }
}