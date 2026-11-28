-- AlterTable
ALTER TABLE "message" ADD COLUMN IF NOT EXISTS "mediaUrl" TEXT;
ALTER TABLE "message" ADD COLUMN IF NOT EXISTS "mediaType" TEXT;
ALTER TABLE "message" ADD COLUMN IF NOT EXISTS "replyToId" TEXT;
ALTER TABLE "message" ADD COLUMN IF NOT EXISTS "expiresAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "message_expiresAt_idx" ON "message"("expiresAt");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'message_replyToId_fkey'
  ) THEN
    ALTER TABLE "message"
      ADD CONSTRAINT "message_replyToId_fkey"
      FOREIGN KEY ("replyToId") REFERENCES "message"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
