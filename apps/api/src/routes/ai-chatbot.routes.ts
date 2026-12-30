import { Router } from "express";

import {
  clearAiChatHistory,
  getAiChatHistory,
  getAiChatbotInsights,
  sendAiChatMessage,
} from "../controllers/ai-chatbot.controller.js";
import { requireAuth } from "../middleware/require-auth.js";
import { validateBody } from "../middleware/validate.js";
import { aiChatMessageSchema } from "../schemas/ai-chatbot.schema.js";

export const aiChatbotRouter = Router();

// AI Chatbot is available exclusively to registered (authenticated) users.
aiChatbotRouter.use("/ai-chatbot", requireAuth);

aiChatbotRouter.get("/ai-chatbot/insights", getAiChatbotInsights);
aiChatbotRouter.get("/ai-chatbot/messages", getAiChatHistory);
aiChatbotRouter.post(
  "/ai-chatbot/messages",
  validateBody(aiChatMessageSchema),
  sendAiChatMessage,
);
aiChatbotRouter.delete("/ai-chatbot/messages", clearAiChatHistory);
