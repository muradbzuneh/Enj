-- Registry of uploaded media, so objects can be removed from the bucket when
-- a post is deleted or its media replaced.

-- CreateTable
CREATE TABLE "media_asset" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'r2',
    "kind" TEXT NOT NULL DEFAULT 'image',
    "mimeType" TEXT,
    "size" INTEGER,
    "verifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_asset_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "media_asset_key_key" ON "media_asset"("key");

-- CreateIndex
CREATE INDEX "media_asset_userId_idx" ON "media_asset"("userId");

-- CreateIndex
CREATE INDEX "media_asset_url_idx" ON "media_asset"("url");

-- AddForeignKey
ALTER TABLE "media_asset" ADD CONSTRAINT "media_asset_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
