import { prisma } from "./prisma.js";
import { canViewUserContent } from "./privacy.js";
import { createAndEmitNotification } from "./socket.js";

const MENTION_REGEX = /(?:^|\s)@([a-zA-Z0-9_]{3,30})\b/g;

export function extractMentionUsernames(text: string): string[] {
  if (!text) return [];
  const usernames = new Set<string>();
  for (const match of text.matchAll(MENTION_REGEX)) {
    const username = match[1]?.toLowerCase();
    if (username) usernames.add(username);
  }
  return Array.from(usernames);
}

/**
 * Notifies users `@mentioned` in a post or comment when their `allowMentions`
 * preference permits it and no block/privacy rule prevents visibility.
 */
export async function notifyMentionedUsers(input: {
  text: string;
  actorId: string;
  actorName: string;
  postId: string;
  contextLabel: "post" | "comment";
  excludeUserIds?: string[];
}) {
  const usernames = extractMentionUsernames(input.text);
  if (usernames.length === 0) return;

  const excluded = new Set([input.actorId, ...(input.excludeUserIds ?? [])]);

  const targets = await prisma.user.findMany({
    where: {
      username: { in: usernames },
      id: { notIn: Array.from(excluded) },
    },
    select: {
      id: true,
      settings: { select: { allowMentions: true } },
    },
  });

  for (const target of targets) {
    if (target.settings?.allowMentions === false) continue;
    if (!(await canViewUserContent(target.id, input.actorId))) continue;

    await createAndEmitNotification({
      type: "mention",
      message: `${input.actorName} mentioned you in a ${input.contextLabel}`,
      actorId: input.actorId,
      userId: target.id,
      postId: input.postId,
    });
  }
}
