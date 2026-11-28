import { Router } from "express";
import {
  getConversations,
  getConversation,
  createConversation,
  getMessages,
  sendMessage,
  deleteMessage,
} from "../controllers/message.controller.js";
import { requireAuth } from "../middleware/require-auth.js";
import { validateBody } from "../middleware/validate.js";
import { createConversationSchema, createMessageSchema } from "../schemas/message.schema.js";

export const messageRouter = Router();

messageRouter.get("/conversations", requireAuth, getConversations);
messageRouter.get("/conversations/:id", requireAuth, getConversation);
messageRouter.post("/conversations", requireAuth, validateBody(createConversationSchema), createConversation);
messageRouter.get("/conversations/:id/messages", requireAuth, getMessages);
messageRouter.post("/conversations/:id/messages", requireAuth, validateBody(createMessageSchema), sendMessage);
messageRouter.delete("/conversations/:id/messages/:messageId", requireAuth, deleteMessage);
