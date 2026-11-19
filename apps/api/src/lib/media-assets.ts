import { prisma } from "./prisma.js";
import { deleteStoredObject } from "./storage.js";

/**
 * Records an uploaded file so it can be traced back to its object in the
 * bucket. Uploads made through the API are confirmed immediately; direct
 * (presigned) uploads are recorded once the browser calls /upload/complete.
 */
export async function recordMediaAsset(input: {
  userId: string;
  key: string;
  url: string;
  provider: string;
  kind: "image" | "video";
  mimeType?: string | null;
  size?: number | null;
  verified?: boolean;
}) {
  return prisma.mediaAsset.upsert({
    where: { key: input.key },
    update: {
      url: input.url,
      provider: input.provider,
      kind: input.kind,
      mimeType: input.mimeType ?? undefined,
      size: input.size ?? undefined,
      ...(input.verified ? { verifiedAt: new Date() } : {}),
    },
    create: {
      userId: input.userId,
      key: input.key,
      url: input.url,
      provider: input.provider,
      kind: input.kind,
      mimeType: input.mimeType ?? null,
      size: input.size ?? null,
      verifiedAt: input.verified ? new Date() : null,
    },
  });
}

/**
 * Deletes the stored object and its registry row for a media URL.
 *
 * Used when a post is deleted or its media replaced. Failures are logged and
 * ignored so a storage hiccup never blocks the actual database operation.
 */
export async function releaseMediaByUrl(url: string | null | undefined, userId?: string) {
  if (!url) return;

  try {
    const assets = await prisma.mediaAsset.findMany({
      where: {
        url,
        ...(userId ? { userId } : {}),
      },
      select: { id: true, key: true },
    });

    for (const asset of assets) {
      await deleteStoredObject(asset.key);
      await prisma.mediaAsset.delete({ where: { id: asset.id } }).catch(() => undefined);
    }
  } catch (error) {
    console.error("RELEASE MEDIA ERROR:", error);
  }
}
