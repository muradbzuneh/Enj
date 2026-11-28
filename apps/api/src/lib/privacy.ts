import { prisma } from "./prisma.js";
import { apiCache } from "./ttl-cache.js";

const PRIVATE_AUTHORS_CACHE_KEY = "privacy:private_author_ids";
const PRIVATE_AUTHORS_TTL_MS = 15_000;

export async function getPrivateAuthorIds(): Promise<string[]> {
  const cached = apiCache.get<string[]>(PRIVATE_AUTHORS_CACHE_KEY);
  if (cached) return cached;

  const rows = await prisma.userSettings.findMany({
    where: { privateAccount: true },
    select: { userId: true },
  });
  const ids = rows.map((row) => row.userId);
  return apiCache.set(PRIVATE_AUTHORS_CACHE_KEY, ids, PRIVATE_AUTHORS_TTL_MS);
}

export function invalidatePrivacyCache(): void {
  apiCache.del(PRIVATE_AUTHORS_CACHE_KEY);
  apiCache.clearPrefix("guest:");
  apiCache.clearPrefix("sidebar:");
}

export type Audience = "everyone" | "followers" | "no_one";

/**
 * True when either user has blocked the other. Blocking is symmetric for
 * visibility: content and messages disappear in both directions.
 */
export async function isBlockedBetween(a: string, b: string): Promise<boolean> {
  if (!a || !b || a === b) return false;

  const block = await prisma.block.findFirst({
    where: {
      OR: [
        { blockerId: a, blockedId: b },
        { blockerId: b, blockedId: a },
      ],
    },
    select: { id: true },
  });

  return Boolean(block);
}

/** Does `followerId` follow `followingId`? */
export async function isFollowing(followerId: string, followingId: string): Promise<boolean> {
  if (!followerId || !followingId || followerId === followingId) return false;

  const follow = await prisma.follow.findUnique({
    where: { followerId_followingId: { followerId, followingId } },
    select: { id: true },
  });

  return Boolean(follow);
}

/**
 * Returns the set of user ids blocked by `viewerId` or blocking `viewerId`.
 */
export async function getBlockedUserIds(viewerId?: string | null): Promise<Set<string>> {
  const blocked = new Set<string>();
  if (!viewerId) return blocked;

  const rows = await prisma.block.findMany({
    where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
    select: { blockerId: true, blockedId: true },
  });

  for (const row of rows) {
    blocked.add(row.blockerId === viewerId ? row.blockedId : row.blockerId);
  }

  return blocked;
}

/**
 * True when `viewerId` is allowed to view content authored by `ownerId`
 * (respects symmetric blocks and private-account follower visibility).
 */
export async function canViewUserContent(
  viewerId: string | null | undefined,
  ownerId: string,
): Promise<boolean> {
  if (viewerId && viewerId === ownerId) return true;
  if (viewerId && (await isBlockedBetween(viewerId, ownerId))) return false;

  const settings = await prisma.userSettings.findUnique({
    where: { userId: ownerId },
    select: { privateAccount: true },
  });

  if (!settings?.privateAccount) return true;
  if (!viewerId) return false;

  return isFollowing(viewerId, ownerId);
}

/**
 * Checks a "everyone | followers | no_one" audience rule against a viewer.
 * `ownerId` is the account that owns the setting, `viewerId` the person
 * attempting the action.
 */
export async function audienceAllows(
  rule: string | null | undefined,
  ownerId: string,
  viewerId: string,
): Promise<boolean> {
  if (viewerId === ownerId) return true;

  switch (rule) {
    case "no_one":
      return false;
    case "followers":
      return isFollowing(viewerId, ownerId);
    case "everyone":
    default:
      return true;
  }
}

/** Can `senderId` start or continue a conversation with `recipientId`? */
export async function canMessage(senderId: string, recipientId: string): Promise<boolean> {
  if (senderId === recipientId) return false;
  if (await isBlockedBetween(senderId, recipientId)) return false;

  const settings = await prisma.userSettings.findUnique({
    where: { userId: recipientId },
    select: { whoCanMessage: true },
  });

  // No settings row yet means untouched defaults: everyone can message.
  return audienceAllows(settings?.whoCanMessage ?? "everyone", recipientId, senderId);
}

/** Can `userId` comment on a post written by `authorId`? */
export async function canComment(userId: string, authorId: string): Promise<boolean> {
  if (userId === authorId) return true;
  if (await isBlockedBetween(userId, authorId)) return false;

  const settings = await prisma.userSettings.findUnique({
    where: { userId: authorId },
    select: { whoCanComment: true },
  });

  return audienceAllows(settings?.whoCanComment ?? "everyone", authorId, userId);
}

/**
 * Prisma `where` fragment that keeps only posts the viewer may see.
 *
 * A private account's posts stay visible to the owner and to accepted
 * followers. Blocked accounts are hidden in both directions.
 */
export async function visiblePostWhere(viewerId?: string | null) {
  const [privateAuthorIds, viewerData] = await Promise.all([
    getPrivateAuthorIds(),
    viewerId
      ? Promise.all([
          prisma.follow.findMany({
            where: { followerId: viewerId },
            select: { followingId: true },
          }),
          prisma.block.findMany({
            where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
            select: { blockerId: true, blockedId: true },
          }),
        ])
      : Promise.resolve(null),
  ]);

  const hidden = new Set<string>(privateAuthorIds);

  if (viewerId && viewerData) {
    const [following, blocks] = viewerData;
    hidden.delete(viewerId);
    for (const f of following) {
      hidden.delete(f.followingId);
    }
    for (const b of blocks) {
      hidden.add(b.blockerId === viewerId ? b.blockedId : b.blockerId);
    }
  }

  if (hidden.size === 0) {
    return {};
  }

  return {
    authorId: { notIn: Array.from(hidden) },
  };
}

/**
 * Ids of authors whose posts must not be shown to the viewer, for queries that
 * fetch rows by id and filter them in JavaScript (trending, search, explore).
 */
export async function getHiddenAuthorIds(viewerId?: string | null): Promise<Set<string>> {
  const hidden = new Set<string>(await getPrivateAuthorIds());
  if (!viewerId) return hidden;

  const [following, blocks] = await Promise.all([
    prisma.follow.findMany({
      where: { followerId: viewerId },
      select: { followingId: true },
    }),
    prisma.block.findMany({
      where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
      select: { blockerId: true, blockedId: true },
    }),
  ]);

  hidden.delete(viewerId);
  for (const f of following) {
    hidden.delete(f.followingId);
  }
  for (const b of blocks) {
    hidden.add(b.blockerId === viewerId ? b.blockedId : b.blockerId);
  }

  return hidden;
}
