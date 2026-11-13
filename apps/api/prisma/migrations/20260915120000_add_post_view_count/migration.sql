-- Add a view counter to posts.

-- AlterTable
ALTER TABLE "post" ADD COLUMN     "viewCount" INTEGER NOT NULL DEFAULT 0;
