import type { Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { releaseMediaByUrl } from "../lib/media-assets.js";
import { canMessage } from "../lib/privacy.js";
import {
  SOCKET_EVENTS,
  emitToConversation,
  emitToUser,
  joinConversationRoom,
} from "../lib/socket.js";

function activeMessageFilter(now = new Date()) {
  return {
    OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
  };
}

function previewTextForMessage(msg: { content: string; mediaType?: string | null; mediaUrl?: string | null }) {
  if (msg.content.trim()) return msg.content;
  if (msg.mediaType === "video") return "Sent a video";
  if (msg.mediaUrl) return "Sent a photo";
  return "";
}

async function purgeExpiredMessages(conversationId?: string) {
  try {
    const expired = await prisma.message.findMany({
      where: {
        ...(conversationId ? { conversationId } : {}),
        expiresAt: { lte: new Date() },
      },
      select: { id: true, authorId: true, mediaUrl: true },
      take: 100,
    });

    if (expired.length === 0) return;

    await prisma.message.deleteMany({
      where: { id: { in: expired.map((m) => m.id) } },
    });

    for (const msg of expired) {
      if (msg.mediaUrl) {
        await releaseMediaByUrl(msg.mediaUrl, msg.authorId);
      }
    }
  } catch (error) {
    console.error("PURGE EXPIRED MESSAGES ERROR:", error);
  }
}

export async function getConversations(req: Request, res: Response) {  try {
    const currentUser = res.locals.session.user;
    const now = new Date();
    void purgeExpiredMessages();

    const participations = await prisma.conversationParticipant.findMany({
      where: { userId: currentUser.id },
      include: {
        conversation: {
          include: {
            participants: {
              include: {
                user: { select: { id: true, name: true, username: true, image: true } },
              },
            },
            messages: {
              where: activeMessageFilter(now),
              orderBy: { createdAt: "desc" },
              take: 1,
              include: { author: { select: { id: true, name: true } } },
            },
          },
        },
      },
      orderBy: { conversation: { createdAt: "desc" } },
    });

    const convIds = participations.map((p) => p.conversationId);
    const unreadGroups = convIds.length
      ? await prisma.message.groupBy({
          by: ["conversationId"],
          where: {
            conversationId: { in: convIds },
            read: false,
            authorId: { not: currentUser.id },
            ...activeMessageFilter(now),
          },
          _count: { _all: true },
        })
      : [];
    const unreadMap = new Map(unreadGroups.map((g) => [g.conversationId, g._count._all]));

    const conversations = participations.map((p) => {
      const other = p.conversation.participants.find(
        (part) => part.userId !== currentUser.id
      );
      const lastMessage = p.conversation.messages[0] || null;

      return {
        id: p.conversationId,
        otherUser: other?.user || null,
        lastMessage: lastMessage
          ? {
              content: previewTextForMessage(lastMessage),
              createdAt: lastMessage.createdAt.toISOString(),
              authorName: lastMessage.author.name,
            }
          : null,
        unreadCount: unreadMap.get(p.conversationId) ?? 0,
        createdAt: p.conversation.createdAt.toISOString(),
      };
    });

    conversations.sort((a, b) => {
      const aTime = a.lastMessage?.createdAt || a.createdAt;
      const bTime = b.lastMessage?.createdAt || b.createdAt;
      return new Date(bTime).getTime() - new Date(aTime).getTime();
    });

    // Join every conversation room so incoming messages arrive live.
    conversations.forEach((c) => joinConversationRoom(currentUser.id, c.id));

    return res.json({ status: "success", data: conversations });
  } catch (error) {
    console.error("GET CONVERSATIONS ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to fetch conversations" });
  }
}

/**
 * A single conversation.
 *
 * Needed when a conversation was just created (Message button on a profile):
 * it is not part of the cached conversation list yet, and without this the
 * chat panel would stay empty until the next poll.
 */
export async function getConversation(req: Request, res: Response) {
  try {
    const currentUser = res.locals.session.user;
    const conversationId = req.params.id as string;

    const now = new Date();
    const participation = await prisma.conversationParticipant.findFirst({
      where: { conversationId, userId: currentUser.id },
      include: {
        conversation: {
          include: {
            participants: {
              include: {
                user: { select: { id: true, name: true, username: true, image: true } },
              },
            },
            messages: {
              where: activeMessageFilter(now),
              orderBy: { createdAt: "desc" },
              take: 1,
              include: { author: { select: { id: true, name: true } } },
            },
          },
        },
      },
    });

    if (!participation) {
      return res.status(404).json({ status: "error", message: "Conversation not found" });
    }

    // Open conversation -> live messages for it.
    joinConversationRoom(currentUser.id, conversationId);

    const other = participation.conversation.participants.find(
      (part) => part.userId !== currentUser.id,
    );
    const lastMessage = participation.conversation.messages[0] || null;

    const unreadCount = await prisma.message.count({
      where: {
        conversationId,
        read: false,
        authorId: { not: currentUser.id },
        ...activeMessageFilter(now),
      },
    });

    return res.json({
      status: "success",
      data: {
        id: conversationId,
        otherUser: other?.user || null,
        lastMessage: lastMessage
          ? {
              content: previewTextForMessage(lastMessage),
              createdAt: lastMessage.createdAt.toISOString(),
              authorName: lastMessage.author.name,
            }
          : null,
        unreadCount,
        createdAt: participation.conversation.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error("GET CONVERSATION ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to fetch conversation" });
  }
}

export async function createConversation(req: Request, res: Response) {
  try {
    const currentUser = res.locals.session.user;
    const { participantId } = req.body;

    if (!participantId) {
      return res.status(400).json({ status: "error", message: "participantId is required" });
    }

    if (participantId === currentUser.id) {
      return res.status(400).json({ status: "error", message: "Cannot start conversation with yourself" });
    }

    const existingParticipant = await prisma.user.findUnique({
      where: { id: participantId },
      select: { id: true },
    });
    if (!existingParticipant) {
      return res.status(404).json({ status: "error", message: "User not found" });
    }

    // Respect the recipient's "who can message me" privacy setting.
    if (!(await canMessage(currentUser.id, participantId))) {
      return res.status(403).json({
        status: "error",
        message: "This account is not accepting messages from you",
      });
    }

    const myParticipations = await prisma.conversationParticipant.findMany({
      where: { userId: currentUser.id },
      select: { conversationId: true },
    });
    const myConvIds = myParticipations.map((p) => p.conversationId);

    const existing = await prisma.conversationParticipant.findFirst({
      where: {
        conversationId: { in: myConvIds },
        userId: participantId,
      },
      select: { conversationId: true },
    });

    if (existing) {
      joinConversationRoom(currentUser.id, existing.conversationId);
      joinConversationRoom(participantId, existing.conversationId);
      return res.json({ status: "success", data: { id: existing.conversationId } });
    }

    const conversation = await prisma.conversation.create({
      data: {
        participants: {
          create: [
            { userId: currentUser.id },
            { userId: participantId },
          ],
        },
      },
    });

    // Both participants listen on the room from now on.
    joinConversationRoom(currentUser.id, conversation.id);
    joinConversationRoom(participantId, conversation.id);

    return res.status(201).json({ status: "success", data: { id: conversation.id } });
  } catch (error) {
    console.error("CREATE CONVERSATION ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to create conversation" });
  }
}

export async function getMessages(req: Request, res: Response) {
  try {
    const currentUser = res.locals.session.user;
    const conversationId = req.params.id as string;
    const page = Math.max(parseInt(req.query.page as string) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 50, 1), 100);
    const skip = (page - 1) * limit;

    const participant = await prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId: currentUser.id } },
    });
    if (!participant) {
      return res.status(403).json({ status: "error", message: "Not a participant" });
    }

    void purgeExpiredMessages(conversationId);
    const now = new Date();
    const activeWhere = {
      conversationId,
      ...activeMessageFilter(now),
    };

    const [messages, total] = await Promise.all([
      prisma.message.findMany({
        where: activeWhere,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        include: {
          author: { select: { id: true, name: true, username: true, image: true } },
          replyTo: {
            select: {
              id: true,
              content: true,
              mediaUrl: true,
              mediaType: true,
              author: { select: { id: true, name: true, username: true } },
            },
          },
        },
      }),
      prisma.message.count({ where: activeWhere }),
    ]);

    await prisma.message.updateMany({
      where: { ...activeWhere, authorId: { not: currentUser.id }, read: false },
      data: { read: true, readAt: now, deliveredAt: now },
    });

    // Live updates for this conversation.
    joinConversationRoom(currentUser.id, conversationId);

    // Let the sender know the messages were read.
    const senderIds = await prisma.conversationParticipant.findMany({
      where: { conversationId, userId: { not: currentUser.id } },
      select: { userId: true },
    });
    senderIds.forEach((s) =>
      emitToUser(s.userId, SOCKET_EVENTS.MESSAGE_READ, {
        conversationId,
        readAt: now.toISOString(),
      }),
    );

    return res.json({
      status: "success",
      data: messages.reverse(),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error("GET MESSAGES ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to fetch messages" });
  }
}

export async function sendMessage(req: Request, res: Response) {
  try {
    const currentUser = res.locals.session.user;
    const conversationId = req.params.id as string;
    const {
      content = "",
      mediaUrl = null,
      mediaType = null,
      replyToId = null,
      expiresInSeconds = null,
    } = req.body;

    const trimmedContent = typeof content === "string" ? content.trim() : "";
    if (!trimmedContent && !mediaUrl) {
      return res.status(400).json({ status: "error", message: "Message must have text or media" });
    }

    const participant = await prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId: currentUser.id } },
    });
    if (!participant) {
      return res.status(403).json({ status: "error", message: "Not a participant" });
    }

    // A block or a "no messages" setting ends the conversation for both sides.
    const others = await prisma.conversationParticipant.findMany({
      where: { conversationId, userId: { not: currentUser.id } },
      select: { userId: true },
    });
    for (const other of others) {
      if (!(await canMessage(currentUser.id, other.userId))) {
        return res.status(403).json({
          status: "error",
          message: "You can no longer send messages in this conversation",
        });
      }
    }

    let validReplyToId: string | null = null;
    if (replyToId) {
      const target = await prisma.message.findFirst({
        where: { id: replyToId, conversationId },
        select: { id: true },
      });
      if (!target) {
        return res.status(400).json({ status: "error", message: "Reply target message not found" });
      }
      validReplyToId = target.id;
    }

    const expiresAt =
      typeof expiresInSeconds === "number" && expiresInSeconds > 0
        ? new Date(Date.now() + expiresInSeconds * 1000)
        : null;

    const message = await prisma.message.create({
      data: {
        content: trimmedContent,
        mediaUrl: mediaUrl || null,
        mediaType: mediaUrl ? mediaType || "image" : null,
        replyToId: validReplyToId,
        expiresAt,
        conversationId,
        authorId: currentUser.id,
      },
      include: {
        author: { select: { id: true, name: true, username: true, image: true } },
        replyTo: {
          select: {
            id: true,
            content: true,
            mediaUrl: true,
            mediaType: true,
            author: { select: { id: true, name: true, username: true } },
          },
        },
      },
    });

    const payloadMessage = {
      ...message,
      expiresAt: message.expiresAt ? message.expiresAt.toISOString() : null,
      createdAt: message.createdAt.toISOString(),
    };

    // Push it to both participants so every open tab is in sync.
    emitToConversation(conversationId, SOCKET_EVENTS.MESSAGE_NEW, payloadMessage);

    return res.status(201).json({
      status: "success",
      data: payloadMessage,
    });
  } catch (error) {
    console.error("SEND MESSAGE ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to send message" });
  }
}

export async function deleteMessage(req: Request, res: Response) {
  try {
    const currentUser = res.locals.session.user;
    const conversationId = req.params.id as string;
    const messageId = req.params.messageId as string;

    const participant = await prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId: currentUser.id } },
    });
    if (!participant) {
      return res.status(403).json({ status: "error", message: "Not a participant" });
    }

    const message = await prisma.message.findFirst({
      where: { id: messageId, conversationId },
      select: { id: true, authorId: true, mediaUrl: true },
    });

    if (!message) {
      return res.status(404).json({ status: "error", message: "Message not found" });
    }

    if (message.authorId !== currentUser.id) {
      return res.status(403).json({ status: "error", message: "You can only delete your own messages" });
    }

    await prisma.message.delete({ where: { id: message.id } });
    if (message.mediaUrl) {
      await releaseMediaByUrl(message.mediaUrl, currentUser.id);
    }

    emitToConversation(conversationId, SOCKET_EVENTS.MESSAGE_DELETED, {
      conversationId,
      messageId: message.id,
    });

    return res.status(204).send();
  } catch (error) {
    console.error("DELETE MESSAGE ERROR:", error);
    return res.status(500).json({ status: "error", message: "Unable to delete message" });
  }
}
