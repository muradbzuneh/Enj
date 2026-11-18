import { prisma } from "./prisma.js";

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
  const visibleAuthorIds = new Set<string>();
  if (viewerId) visibleAuthorIds.add(viewerId);

  const hiddenAuthorIds = new Set<string>();

  if (viewerId) {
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

    following.forEach((f) => visibleAuthorIds.add(f.followingId));
    blocks.forEach((b) => {
      hiddenAuthorIds.add(b.blockerId === viewerId ? b.blockedId : b.blockerId);
    });
  } else {
    // Anonymous visitors only see public (non-private) authors.
  }

  const or: Record<string, unknown>[] = [
    { author: { settings: { is: null } } },
    { author: { settings: { is: { privateAccount: false } } } },
  ];

  if (visibleAuthorIds.size > 0) {
    or.push({ authorId: { in: Array.from(visibleAuthorIds) } });
  }

  return {
    AND: [
      { OR: or },
      ...(hiddenAuthorIds.size > 0
        ? [{ authorId: { notIn: Array.from(hiddenAuthorIds) } }]
        : []),
    ],
  };
}

/**
 * Ids of authors whose posts must not be shown to the viewer, for queries that
 * fetch rows by id and filter them in JavaScript (trending, search, explore).
 */
export async function getHiddenAuthorIds(viewerId?: string | null): Promise<Set<string>> {
  const hidden = new Set<string>();

  const [privateAccounts, blocks] = await Promise.all([
    prisma.userSettings.findMany({
      where: { privateAccount: true },
      select: { userId: true },
    }),
    viewerId
      ? prisma.block.findMany({
          where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] },
          select: { blockerId: true, blockedId: true },
        })
      : Promise.resolve([] as { blockerId: string; blockedId: string }[]),
  ]);

  const visible = new Set<string>();
  if (viewerId) {
    visible.add(viewerId);
    const following = await prisma.follow.findMany({
      where: { followerId: viewerId },
      select: { followingId: true },
    });
    following.forEach((f) => visible.add(f.followingId));
  }

  privateAccounts.forEach((row) => {
    if (!visible.has(row.userId)) hidden.add(row.userId);
  });

  blocks.forEach((b) => {
    hidden.add(b.blockerId === viewerId ? b.blockedId : b.blockerId);
  });

  return hidden;
}
