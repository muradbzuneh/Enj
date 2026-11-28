import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { visiblePostWhere } from "../lib/privacy.js";
import { apiCache } from "../lib/ttl-cache.js";

export async function getPopularHashtags(req: Request, res: Response) {
  try {
    const currentUser = res.locals.session?.user;
    const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 20, 1), 50);

    const cacheKey = !currentUser ? `guest:hashtags:${limit}` : null;
    if (cacheKey) {
      const cached = apiCache.get<Array<{ tag: string; count: number }>>(cacheKey);
      if (cached) {
        return res.json({ status: "success", data: cached });
      }
    }

    const posts = await prisma.post.findMany({
      where: await visiblePostWhere(currentUser?.id),
      select: { content: true },
      orderBy: { createdAt: "desc" },
      take: 500,
    });

    const hashtagMap = new Map<string, number>();
    for (const post of posts) {
      const matches = post.content.match(/#[\w\u0590-\u05FF]+/g);
      if (matches) {
        for (const tag of matches) {
          const lower = tag.toLowerCase();
          hashtagMap.set(lower, (hashtagMap.get(lower) || 0) + 1);
        }
      }
    }

    const sorted = Array.from(hashtagMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([tag, count]) => ({ tag, count }));

    if (cacheKey) {
      apiCache.set(cacheKey, sorted, 20_000);
    }

    return res.json({ status: "success", data: sorted });
  } catch (error) {
    console.error("GET POPULAR HASHTAGS ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to fetch hashtags" });
  }
}

export async function getSidebarConfig(req: Request, res: Response) {
  try {
    const currentUser = res.locals.session?.user;

    if (!currentUser) {
      const cachedGuest = apiCache.get<Record<string, unknown>>("sidebar:guest");
      if (cachedGuest) {
        return res.json(cachedGuest);
      }
    }

    const visibleWhere = await visiblePostWhere(currentUser?.id);

    const [totalPosts, totalReels, totalCreators, savedCount, unreadMessages] =
      await Promise.all([
        prisma.post.count({ where: visibleWhere }),
        prisma.post.count({
          where: {
            AND: [visibleWhere, { mediaUrl: { not: null } }],
          },
        }),
        prisma.user.count(),
        currentUser
          ? prisma.bookmark.count({ where: { userId: currentUser.id } })
          : Promise.resolve(0),
        currentUser
          ? prisma.message.count({
              where: {
                authorId: { not: currentUser.id },
                read: false,
                conversation: {
                  participants: {
                    some: { userId: currentUser.id },
                  },
                },
              },
            })
          : Promise.resolve(0),
      ]);

    const items = [
      {
        key: "home",
        label: "Home",
        path: "/",
        iconKey: "home",
        requiresAuth: false,
        exact: true,
        badgeCount: 0,
        feature: {
          title: "Home Feed",
          subtitle: "Stories, Reels preview & community updates",
          description: `Browse highlights across ${totalPosts} posts from ${totalCreators} creators on Enj.`,
          highlights: [
            "Preview trending community posts & Reels",
            "Sign in to unlock Following feed & publishing",
          ],
          ctaLabel: "Create free account",
        },
      },
      {
        key: "reels",
        label: "Reels",
        path: "/reels",
        iconKey: "reels",
        requiresAuth: false,
        exact: false,
        badgeCount: currentUser ? totalReels : Math.min(totalReels, 5),
        feature: {
          title: "Enj Reels",
          subtitle: "Short-form photos & vertical video clips",
          description: `Watch ${totalReels} full-screen Reels from creators with swipe, sound toggle & saves.`,
          highlights: [
            "Guests preview up to 5 Reels right away",
            "Sign in to watch all Reels, like & bookmark",
          ],
          ctaLabel: "Join to unlock all Reels",
        },
      },
      {
        key: "explore",
        label: "Explore",
        path: "/explore",
        iconKey: "explore",
        requiresAuth: false,
        exact: false,
        badgeCount: 0,
        feature: {
          title: "Explore & Trends",
          subtitle: "Discover creators, trending posts & tags",
          description: `Explore rising creators and popular hashtags across ${totalCreators} accounts.`,
          highlights: [
            "Trending visual grid & latest posts",
            "Hashtag discovery across the community",
          ],
          ctaLabel: "Create free account",
        },
      },
      {
        key: "messages",
        label: "Messages",
        path: "/messages",
        iconKey: "messages",
        requiresAuth: true,
        exact: false,
        badgeCount: unreadMessages,
        feature: {
          title: "Real-Time Direct Messages",
          subtitle: "Instant chats with media, replies & disappearing snaps",
          description: `Connect 1-on-1 with ${totalCreators} creators on Enj through live WebSocket messaging.`,
          highlights: [
            "Send instant text, photos, videos & reply threads",
            "Live typing indicators, read receipts & disappearing timers",
            "Unsend messages anytime from any conversation",
          ],
          ctaLabel: "Join to start messaging",
        },
      },
      {
        key: "saved",
        label: "Saved",
        path: "/saved",
        iconKey: "saved",
        requiresAuth: true,
        exact: false,
        badgeCount: savedCount,
        feature: {
          title: "Saved Collection",
          subtitle: "Your private bookmark library across every device",
          description: `Bookmark favorite posts and any of our ${totalReels} Reels so you can revisit them anytime.`,
          highlights: [
            "1-tap save from Home Feed, Explore, or Reels",
            "Synced privately to your account across devices",
            "Organize inspiration & clips without clutter",
          ],
          ctaLabel: "Join to save posts",
        },
      },
      {
        key: "search",
        label: "Search",
        path: "/search",
        iconKey: "search",
        requiresAuth: false,
        exact: false,
        badgeCount: 0,
        feature: {
          title: "Global Search",
          subtitle: "Find people, posts & hashtags instantly",
          description: `Search across ${totalPosts} posts and ${totalCreators} creators.`,
          highlights: [
            "Instant keyword & #hashtag lookup",
            "Discover creators to follow",
          ],
          ctaLabel: "Create free account",
        },
      },
      {
        key: "settings",
        label: "Settings",
        path: "/settings/profile",
        iconKey: "settings",
        requiresAuth: true,
        exact: true,
        badgeCount: 0,
        feature: {
          title: "Privacy & Account Controls",
          subtitle: "Customize who reaches you, media playback & security",
          description:
            "Take full control of your Enj profile, privacy rules, quiet hours, and data preferences.",
          highlights: [
            "Private account mode, DM & comment permissions",
            "Notification quiet hours & activity status controls",
            "Data saver & autoplay video preferences",
          ],
          ctaLabel: "Join to customize privacy",
        },
      },
      {
        key: "profile",
        label: "Profile",
        path: currentUser ? `/profile/${currentUser.id}` : "/login",
        iconKey: "profile",
        requiresAuth: true,
        exact: false,
        badgeCount: 0,
        feature: {
          title: "Your Creator Profile",
          subtitle: "Build your identity, followers, posts & 24h Stories",
          description: `Claim your unique @handle, showcase your posts & banners, and grow with ${totalCreators} members.`,
          highlights: [
            "Custom avatar, banner photo, bio, website & location",
            "Publish posts, Reels & 24-hour gradient/media Stories",
            "See followers, following, likes & viewer analytics",
          ],
          ctaLabel: "Claim your profile",
        },
      },
    ];

    const payload = {
      status: "success",
      data: {
        items,
        stats: {
          totalPosts,
          totalReels,
          totalCreators,
          savedCount,
          unreadMessages,
        },
      },
    };

    if (!currentUser) {
      apiCache.set("sidebar:guest", payload, 20_000);
    }

    return res.json(payload);
  } catch (error) {
    console.error("GET SIDEBAR CONFIG ERROR:", error);
    return res
      .status(500)
      .json({ status: "error", message: "Unable to load sidebar configuration" });
  }
}
