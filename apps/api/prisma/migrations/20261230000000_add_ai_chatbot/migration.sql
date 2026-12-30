-- Add AI Chatbot preference to user_settings and ai_chat_message history table.

ALTER TABLE "user_settings"
ADD COLUMN "aiChatbotEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "aiChatbotTone" TEXT NOT NULL DEFAULT 'growth';

CREATE TABLE "ai_chat_message" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_chat_message_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ai_chat_message_userId_createdAt_idx" ON "ai_chat_message"("userId", "createdAt");

ALTER TABLE "ai_chat_message"
ADD CONSTRAINT "ai_chat_message_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
