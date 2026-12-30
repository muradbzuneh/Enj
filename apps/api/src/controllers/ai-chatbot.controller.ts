import type { Request, Response } from "express";

import { prisma } from "../lib/prisma.js";
import { ensureUserSettings } from "../lib/settings.js";
import {
  generateAiChatbotReply,
  getUserEngagementInsights,
  type AiChatbotTone,
} from "../services/ai-chatbot.service.js";

function parseMetadata(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function requireChatbotEnabled(userId: string, res: Response) {
  const settings = await ensureUserSettings(userId);
  if (!settings.aiChatbotEnabled) {
    res.status(403).json({
      status: "error",
      code: "AI_CHATBOT_DISABLED",
      message:
        "AI Chatbot is currently turned off in your Settings. Enable it in Settings to use impression and engagement insights.",
    });
    return null;
  }
  return settings;
}

export async function getAiChatbotInsights(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;
    const settings = await requireChatbotEnabled(user.id, res);
    if (!settings) return;

    const insights = await getUserEngagementInsights(user.id);
    return res.json({
      status: "success",
      data: {
        enabled: settings.aiChatbotEnabled,
        tone: settings.aiChatbotTone,
        insights,
      },
    });
  } catch (error) {
    console.error("AI CHATBOT INSIGHTS ERROR:", error);
    return res
      .status(500)
      .json({ status: "error", message: "Unable to load AI insights" });
  }
}

export async function getAiChatHistory(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;
    const settings = await requireChatbotEnabled(user.id, res);
    if (!settings) return;

    const messages = await prisma.aiChatMessage.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
      take: 60,
    });

    return res.json({
      status: "success",
      data: messages.map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        metadata: parseMetadata(m.metadata),
        createdAt: m.createdAt,
      })),
    });
  } catch (error) {
    console.error("AI CHAT HISTORY ERROR:", error);
    return res
      .status(500)
      .json({ status: "error", message: "Unable to load chat history" });
  }
}

export async function sendAiChatMessage(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;
    const settings = await requireChatbotEnabled(user.id, res);
    if (!settings) return;

    const { message, context } = req.body as {
      message: string;
      context?: { page?: string; draftText?: string };
    };

    const [userMsg, insights] = await Promise.all([
      prisma.aiChatMessage.create({
        data: {
          userId: user.id,
          role: "user",
          content: message,
          metadata: context ? JSON.stringify(context) : null,
        },
      }),
      getUserEngagementInsights(user.id),
    ]);

    const reply = await generateAiChatbotReply({
      message,
      tone: (settings.aiChatbotTone as AiChatbotTone) || "growth",
      insights,
      context,
    });

    const assistantMeta =
      reply.suggestedPostDraft || reply.actionType || reply.quickPrompts
        ? JSON.stringify({
            suggestedPostDraft: reply.suggestedPostDraft ?? null,
            actionType: reply.actionType ?? "general",
            quickPrompts: reply.quickPrompts ?? [],
          })
        : null;

    const assistantMsg = await prisma.aiChatMessage.create({
      data: {
        userId: user.id,
        role: "assistant",
        content: reply.content,
        metadata: assistantMeta,
      },
    });

    return res.status(201).json({
      status: "success",
      data: {
        userMessage: {
          id: userMsg.id,
          role: userMsg.role,
          content: userMsg.content,
          metadata: parseMetadata(userMsg.metadata),
          createdAt: userMsg.createdAt,
        },
        assistantMessage: {
          id: assistantMsg.id,
          role: assistantMsg.role,
          content: assistantMsg.content,
          metadata: parseMetadata(assistantMsg.metadata),
          createdAt: assistantMsg.createdAt,
        },
        insights,
      },
    });
  } catch (error) {
    console.error("AI CHAT SEND ERROR:", error);
    return res
      .status(500)
      .json({ status: "error", message: "Unable to generate AI response" });
  }
}

export async function clearAiChatHistory(req: Request, res: Response) {
  try {
    const user = res.locals.session.user;
    await prisma.aiChatMessage.deleteMany({
      where: { userId: user.id },
    });
    return res.status(204).send();
  } catch (error) {
    console.error("AI CHAT CLEAR ERROR:", error);
    return res
      .status(500)
      .json({ status: "error", message: "Unable to clear chat history" });
  }
}
