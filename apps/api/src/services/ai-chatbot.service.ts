import { prisma } from "../lib/prisma.js";

export type AiChatbotTone = "growth" | "creative" | "analytical" | "friendly";

export interface TopPostSummary {
  id: string;
  contentPreview: string;
  impressions: number;
  likes: number;
  comments: number;
  bookmarks: number;
  hasMedia: boolean;
  createdAt: string;
}

export interface UserEngagementInsights {
  userId: string;
  displayName: string;
  username: string | null;
  hasBio: boolean;
  followerCount: number;
  followingCount: number;
  postCount: number;
  totalImpressions: number;
  totalLikes: number;
  totalComments: number;
  totalBookmarks: number;
  totalInteractions: number;
  engagementRate: number;
  avgImpressionsPerPost: number;
  mediaPostsCount: number;
  textPostsCount: number;
  mediaAvgImpressions: number;
  textAvgImpressions: number;
  activeStoriesCount: number;
  topPost: TopPostSummary | null;
  topUserHashtags: string[];
  trendingHashtags: string[];
  growthScore: number;
  recommendations: string[];
}

export interface AiChatReplyResult {
  content: string;
  suggestedPostDraft?: string;
  actionType?: "insights" | "draft" | "hashtags" | "reels_stories" | "engagement" | "general";
  quickPrompts?: string[];
}

/**
 * Aggregates real impressions, engagement, and content patterns for a
 * registered user directly from the ENJ database.
 */
export async function getUserEngagementInsights(
  userId: string,
): Promise<UserEngagementInsights> {
  const now = new Date();

  const [userRecord, posts, activeStoriesCount, trendingTagGroups] =
    await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          username: true,
          bio: true,
          _count: {
            select: {
              followers: true,
              following: true,
              posts: true,
            },
          },
        },
      }),
      prisma.post.findMany({
        where: { authorId: userId },
        orderBy: { createdAt: "desc" },
        take: 30,
        select: {
          id: true,
          content: true,
          mediaUrl: true,
          viewCount: true,
          createdAt: true,
          hashtags: {
            select: { tag: true },
          },
          _count: {
            select: {
              likes: true,
              comments: true,
              bookmarks: true,
            },
          },
        },
      }),
      prisma.story.count({
        where: {
          authorId: userId,
          expiresAt: { gt: now },
        },
      }),
      prisma.postHashtag.groupBy({
        by: ["tag"],
        _count: { tag: true },
        orderBy: { _count: { tag: "desc" } },
        take: 8,
      }),
    ]);

  let totalImpressions = 0;
  let totalLikes = 0;
  let totalComments = 0;
  let totalBookmarks = 0;
  let mediaPostsCount = 0;
  let textPostsCount = 0;
  let mediaImpressions = 0;
  let textImpressions = 0;

  const userTagFreq = new Map<string, number>();
  let topPost: TopPostSummary | null = null;
  let topPostScore = -1;

  for (const post of posts) {
    const impressions = post.viewCount ?? 0;
    const likes = post._count.likes;
    const comments = post._count.comments;
    const bookmarks = post._count.bookmarks;

    totalImpressions += impressions;
    totalLikes += likes;
    totalComments += comments;
    totalBookmarks += bookmarks;

    if (post.mediaUrl) {
      mediaPostsCount += 1;
      mediaImpressions += impressions;
    } else {
      textPostsCount += 1;
      textImpressions += impressions;
    }

    for (const h of post.hashtags) {
      userTagFreq.set(h.tag, (userTagFreq.get(h.tag) ?? 0) + 1);
    }

    const score = impressions + likes * 3 + comments * 5 + bookmarks * 4;
    if (score > topPostScore) {
      topPostScore = score;
      topPost = {
        id: post.id,
        contentPreview:
          post.content.length > 90
            ? `${post.content.slice(0, 87)}...`
            : post.content,
        impressions,
        likes,
        comments,
        bookmarks,
        hasMedia: Boolean(post.mediaUrl),
        createdAt: post.createdAt.toISOString(),
      };
    }
  }

  const totalInteractions = totalLikes + totalComments + totalBookmarks;
  const engagementRate =
    totalImpressions > 0
      ? Number(((totalInteractions / totalImpressions) * 100).toFixed(2))
      : 0;
  const analyzedCount = posts.length;
  const avgImpressionsPerPost =
    analyzedCount > 0 ? Math.round(totalImpressions / analyzedCount) : 0;
  const mediaAvgImpressions =
    mediaPostsCount > 0 ? Math.round(mediaImpressions / mediaPostsCount) : 0;
  const textAvgImpressions =
    textPostsCount > 0 ? Math.round(textImpressions / textPostsCount) : 0;

  const topUserHashtags = [...userTagFreq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([tag]) => tag);

  const trendingHashtags = trendingTagGroups.map((g) => g.tag);

  // Growth score (0-100)
  let growthScore = 25;
  if (userRecord?.bio?.trim()) growthScore += 10;
  if ((userRecord?._count.posts ?? 0) >= 3) growthScore += 15;
  if (mediaPostsCount > 0) growthScore += 15;
  if (topUserHashtags.length > 0) growthScore += 10;
  if (engagementRate >= 3) growthScore += 15;
  else if (engagementRate > 0) growthScore += 8;
  if (activeStoriesCount > 0) growthScore += 10;
  growthScore = Math.min(100, growthScore);

  const recommendations: string[] = [];
  if (!userRecord?.bio?.trim()) {
    recommendations.push(
      "Add a clear creator bio in Settings so profile visitors immediately know why to follow you.",
    );
  }
  if (analyzedCount === 0) {
    recommendations.push(
      "Publish your first post with an engaging photo or short video plus 2–3 trending hashtags to enter Explore.",
    );
  } else if (mediaAvgImpressions > textAvgImpressions && mediaPostsCount < analyzedCount) {
    recommendations.push(
      `Your media posts average ${mediaAvgImpressions} impressions vs ${textAvgImpressions} for text-only. Attach visuals or Reels to boost reach.`,
    );
  }
  if (topUserHashtags.length === 0 && trendingHashtags.length > 0) {
    recommendations.push(
      `Include 2–3 trending hashtags like #${trendingHashtags.slice(0, 3).join(" #")} to appear in Explore discovery.`,
    );
  }
  if (activeStoriesCount === 0) {
    recommendations.push(
      "Share a 24h Story to stay at the top of your followers' home feed and spark quick reactions.",
    );
  }
  if (recommendations.length < 3) {
    recommendations.push(
      "End your posts with an open-ended question to turn passive impressions into comments and deeper engagement.",
    );
  }

  return {
    userId,
    displayName: userRecord?.name || userRecord?.username || "Creator",
    username: userRecord?.username ?? null,
    hasBio: Boolean(userRecord?.bio?.trim()),
    followerCount: userRecord?._count.followers ?? 0,
    followingCount: userRecord?._count.following ?? 0,
    postCount: userRecord?._count.posts ?? 0,
    totalImpressions,
    totalLikes,
    totalComments,
    totalBookmarks,
    totalInteractions,
    engagementRate,
    avgImpressionsPerPost,
    mediaPostsCount,
    textPostsCount,
    mediaAvgImpressions,
    textAvgImpressions,
    activeStoriesCount,
    topPost,
    topUserHashtags,
    trendingHashtags,
    growthScore,
    recommendations: recommendations.slice(0, 3),
  };
}

function tonePrefix(tone: AiChatbotTone, name: string): string {
  switch (tone) {
    case "analytical":
      return `Here is the data-backed breakdown for @${name}:`;
    case "creative":
      return `Let's spark something memorable, ${name}!`;
    case "friendly":
      return `Hey ${name}! Glad we're teaming up on your reach.`;
    case "growth":
    default:
      return `${name}, let's turn your impressions into real momentum:`;
  }
}

function buildHashtagString(insights: UserEngagementInsights): string {
  const combined = Array.from(
    new Set([...insights.topUserHashtags, ...insights.trendingHashtags]),
  ).slice(0, 3);
  if (combined.length === 0) return "#ENJ #Creators #Community";
  return combined.map((t) => `#${t.replace(/^#/, "")}`).join(" ");
}

async function tryExternalLlm(params: {
  message: string;
  tone: AiChatbotTone;
  insights: UserEngagementInsights;
  page?: string;
  draftText?: string;
}): Promise<string | null> {
  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (!openAiKey) return null;

  try {
    const systemPrompt = [
      `You are the ENJ AI Growth & Engagement Assistant.`,
      `Tone: ${params.tone}. Keep responses concise, actionable, and tailored to the ENJ social platform (Posts, Reels, Stories, Explore, Hashtags, DMs).`,
      `User analytics: ${JSON.stringify({
        displayName: params.insights.displayName,
        followers: params.insights.followerCount,
        posts: params.insights.postCount,
        impressions: params.insights.totalImpressions,
        engagementRate: `${params.insights.engagementRate}%`,
        avgImpressionsPerPost: params.insights.avgImpressionsPerPost,
        topUserHashtags: params.insights.topUserHashtags,
        trendingHashtags: params.insights.trendingHashtags,
        growthScore: params.insights.growthScore,
      })}`,
      params.page ? `Current page: ${params.page}` : "",
      params.draftText ? `User's current post draft: "${params.draftText}"` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openAiKey}`,
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.7,
        max_tokens: 400,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: params.message },
        ],
      }),
    });

    if (!response.ok) return null;
    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

/**
 * Generates an intelligent, context-aware response for the user's impression
 * and engagement goals, using their live ENJ metrics.
 */
export async function generateAiChatbotReply(params: {
  message: string;
  tone: AiChatbotTone;
  insights: UserEngagementInsights;
  context?: { page?: string; draftText?: string };
}): Promise<AiChatReplyResult> {
  const { message, tone, insights, context } = params;
  const lower = message.toLowerCase();
  const handle = insights.username || insights.displayName;
  const tags = buildHashtagString(insights);

  // Use external LLM if configured, while still extracting any draft suggestion.
  const externalReply = await tryExternalLlm({
    message,
    tone,
    insights,
    page: context?.page,
    draftText: context?.draftText,
  });

  if (externalReply) {
    return {
      content: externalReply,
      actionType: "general",
      quickPrompts: [
        "Analyze my impressions",
        "Draft a viral post",
        "Best hashtags for me",
      ],
    };
  }

  // 1. Draft / Rewrite / Post Idea / Hook intent
  if (
    context?.draftText ||
    /\b(draft|write|idea|ideas|hook|caption|post|viral|improve|rewrite)\b/.test(
      lower,
    )
  ) {
    const draftBase = context?.draftText?.trim();
    const suggestedPostDraft = draftBase
      ? `${draftBase.slice(0, 180)} — What's your take on this? Drop it below 👇 ${tags}`.slice(
          0,
          278,
        )
      : `Real talk: what's one small habit or project that completely changed your week? Building in public & learning every day ✨ ${tags}`.slice(
          0,
          278,
        );

    const content = [
      tonePrefix(tone, handle),
      "",
      draftBase
        ? `I upgraded your draft with a conversation-starter hook and discovery tags:`
        : `Here is a high-engagement post draft tailored to your audience (${insights.followerCount} followers) and current ENJ trends:`,
      "",
      `> "${suggestedPostDraft}"`,
      "",
      `Why this works: Posts ending in a direct question earn more comments, which signals Explore & "For You" feeds to push your post to more impressions.`,
    ].join("\n");

    return {
      content,
      suggestedPostDraft,
      actionType: "draft",
      quickPrompts: [
        "Give me another post hook",
        "Best hashtags for this",
        "How do I boost Reel reach?",
      ],
    };
  }

  // 2. Impressions / Analytics / Engagement breakdown
  if (
    /\b(impression|impressions|analytic|analytics|stat|stats|view|views|reach|perform|score|rate)\b/.test(
      lower,
    )
  ) {
    const topPostLine = insights.topPost
      ? `• **Top Post**: "${insights.topPost.contentPreview}" (${insights.topPost.impressions} impressions, ${insights.topPost.likes} likes, ${insights.topPost.comments} comments)`
      : `• **Top Post**: Publish your first post to start tracking top performers.`;

    const content = [
      tonePrefix(tone, handle),
      "",
      `📊 **Your Live ENJ Snapshot** (Growth Score: **${insights.growthScore}/100**)`,
      `• **Total Impressions**: ${insights.totalImpressions.toLocaleString()} across ${insights.postCount} post(s)`,
      `• **Engagement Rate**: ${insights.engagementRate}% (${insights.totalLikes} likes · ${insights.totalComments} comments · ${insights.totalBookmarks} saves)`,
      `• **Avg Impressions / Post**: ${insights.avgImpressionsPerPost}`,
      topPostLine,
      "",
      `🎯 **Top Actions to Lift Your Reach**:`,
      ...insights.recommendations.map((rec, i) => `${i + 1}. ${rec}`),
    ].join("\n");

    return {
      content,
      actionType: "insights",
      quickPrompts: [
        "Draft a high-engagement post",
        "Best hashtags for my niche",
        "Boost my Reel & Story reach",
      ],
    };
  }

  // 3. Hashtags & Explore discovery
  if (/\b(hashtag|hashtags|tag|tags|explore|trend|trending|discover)\b/.test(lower)) {
    const trendingLine =
      insights.trendingHashtags.length > 0
        ? insights.trendingHashtags.map((t) => `#${t}`).join(" ")
        : "#ENJ #Creators #DailyVibe";
    const userLine =
      insights.topUserHashtags.length > 0
        ? insights.topUserHashtags.map((t) => `#${t}`).join(" ")
        : "None used yet";

    const content = [
      tonePrefix(tone, handle),
      "",
      `#️⃣ **Hashtag & Explore Strategy**`,
      `• **Trending on ENJ right now**: ${trendingLine}`,
      `• **Your most-used tags**: ${userLine}`,
      "",
      `💡 **Rule of 3**: Pair 1 broad trending tag + 2 niche tags at the end of your post. Avoid stuffing 8+ tags — focused tags help ENJ match your post to the right Explore audience.`,
    ].join("\n");

    return {
      content,
      actionType: "hashtags",
      quickPrompts: [
        "Draft a post with these tags",
        "Analyze my impressions",
      ],
    };
  }

  // 4. Reels & Stories
  if (/\b(reel|reels|story|stories|video|media)\b/.test(lower)) {
    const content = [
      tonePrefix(tone, handle),
      "",
      `🎬 **Reels & Stories Playbook**`,
      `• **Media vs Text**: Your media posts average **${insights.mediaAvgImpressions}** impressions vs **${insights.textAvgImpressions}** for text-only posts.`,
      `• **Active Stories**: You currently have **${insights.activeStoriesCount}** active 24h Story(s).`,
      "",
      `**3 Ways to Maximize Video & Story Reach**:`,
      `1. Hook viewers in the first 2 seconds of a Reel with a bold visual or question.`,
      `2. Post a quick 24h Story whenever you publish a new post so followers tap through.`,
      `3. Reply to Story reactions via DMs to build loyal repeat engagers.`,
    ].join("\n");

    return {
      content,
      actionType: "reels_stories",
      quickPrompts: [
        "Draft a caption for my Reel",
        "Analyze my impressions",
      ],
    };
  }

  // 5. Default / General overview
  const pageHint = context?.page
    ? ` I see you're currently on **${context.page}** — ask me anything about optimizing your presence here!`
    : "";

  const content = [
    tonePrefix(tone, handle),
    "",
    `Your current **Growth Score is ${insights.growthScore}/100** with **${insights.totalImpressions.toLocaleString()} impressions** and a **${insights.engagementRate}% engagement rate**.${pageHint}`,
    "",
    `Here is how I can help you grow right now:`,
    `• **Analyze Impressions**: Break down what's driving your views & likes`,
    `• **Draft Viral Posts**: Write scroll-stopping hooks you can send straight to the Post Composer`,
    `• **Hashtag Strategy**: Match your content with live trending ENJ tags`,
    `• **Reels & Stories**: Turn casual viewers into loyal followers`,
  ].join("\n");

  return {
    content,
    actionType: "general",
    quickPrompts: [
      "Analyze my impressions & engagement",
      "Draft a high-engagement post",
      "Best hashtags for my niche",
      "How to boost Reel & Story reach",
    ],
  };
}
