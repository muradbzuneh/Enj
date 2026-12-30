import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

import { app } from "../dist/app.js";
import { updateSettingsSchema } from "../dist/schemas/settings.schema.js";
import { aiChatMessageSchema } from "../dist/schemas/ai-chatbot.schema.js";
import { generateAiChatbotReply } from "../dist/services/ai-chatbot.service.js";

const sampleInsights = {
  userId: "u1",
  displayName: "Alex",
  username: "alex",
  hasBio: true,
  followerCount: 120,
  followingCount: 45,
  postCount: 8,
  totalImpressions: 2450,
  totalLikes: 180,
  totalComments: 34,
  totalBookmarks: 19,
  totalInteractions: 233,
  engagementRate: 9.51,
  avgImpressionsPerPost: 306,
  mediaPostsCount: 5,
  textPostsCount: 3,
  mediaAvgImpressions: 400,
  textAvgImpressions: 150,
  activeStoriesCount: 1,
  topPost: {
    id: "p1",
    contentPreview: "Shipping our new creator studio today!",
    impressions: 820,
    likes: 64,
    comments: 14,
    bookmarks: 9,
    hasMedia: true,
    createdAt: "2026-12-28T10:00:00.000Z",
  },
  topUserHashtags: ["design", "buildinpublic"],
  trendingHashtags: ["enj", "creators", "photography"],
  growthScore: 85,
  recommendations: [
    "Your media posts average 400 impressions vs 150 for text-only. Attach visuals or Reels to boost reach.",
  ],
};

test("updateSettingsSchema validates aiChatbotEnabled and aiChatbotTone", () => {
  const valid = updateSettingsSchema.safeParse({
    aiChatbotEnabled: false,
    aiChatbotTone: "analytical",
  });
  assert.equal(valid.success, true);

  const invalidTone = updateSettingsSchema.safeParse({
    aiChatbotTone: "robotic",
  });
  assert.equal(invalidTone.success, false);
});

test("aiChatMessageSchema enforces non-empty bounded messages", () => {
  assert.equal(aiChatMessageSchema.safeParse({ message: "   " }).success, false);
  assert.equal(
    aiChatMessageSchema.safeParse({
      message: "Analyze my impressions",
      context: { page: "/profile/alex" },
    }).success,
    true,
  );
});

test("generateAiChatbotReply returns tailored analytics, drafts, and hashtag guidance", async () => {
  const analyticsReply = await generateAiChatbotReply({
    message: "Analyze my impressions & engagement",
    tone: "analytical",
    insights: sampleInsights,
  });
  assert.equal(analyticsReply.actionType, "insights");
  assert.ok(
    analyticsReply.content.includes(sampleInsights.totalImpressions.toLocaleString()),
  );
  assert.ok(analyticsReply.content.includes("9.51%"));
  assert.ok(analyticsReply.content.includes("85/100"));

  const draftReply = await generateAiChatbotReply({
    message: "Draft a high-engagement post",
    tone: "creative",
    insights: sampleInsights,
    context: { draftText: "Launching our new dark mode update" },
  });
  assert.equal(draftReply.actionType, "draft");
  assert.ok(draftReply.suggestedPostDraft);
  assert.ok(draftReply.suggestedPostDraft.length <= 280);

  const hashtagReply = await generateAiChatbotReply({
    message: "Best hashtags for my niche",
    tone: "growth",
    insights: sampleInsights,
  });
  assert.equal(hashtagReply.actionType, "hashtags");
  assert.ok(hashtagReply.content.includes("#enj"));
});

test("AI chatbot routes require authentication", async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const [insightsRes, messagesRes, sendRes] = await Promise.all([
      fetch(`${baseUrl}/api/ai-chatbot/insights`),
      fetch(`${baseUrl}/api/ai-chatbot/messages`),
      fetch(`${baseUrl}/api/ai-chatbot/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "Hello" }),
      }),
    ]);

    assert.equal(insightsRes.status, 401);
    assert.equal(messagesRes.status, 401);
    assert.equal(sendRes.status, 401);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
