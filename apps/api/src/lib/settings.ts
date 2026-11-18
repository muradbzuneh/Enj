import { prisma } from "./prisma.js";

/**
 * Settings are stored per user in their own table and created lazily.
 * Reading them never fails for an older account: the defaults are inserted the
 * first time they are needed.
 */
export type UserSettingsRow = Awaited<ReturnType<typeof ensureUserSettings>>;

export async function ensureUserSettings(userId: string) {
  return prisma.userSettings.upsert({
    where: { userId },
    update: {},
    create: { userId },
  });
}

/** "22:00" -> minutes since midnight */
function toMinutes(value: string): number {
  const [hours, minutes] = value.split(":").map((part) => Number(part));
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0;
  return (hours % 24) * 60 + (minutes % 60);
}

/**
 * True while the user's quiet hours are active. Handles ranges that cross
 * midnight (for example 22:00 -> 07:00).
 */
export function isInQuietHours(
  settings: { quietHoursEnabled: boolean; quietHoursStart: string; quietHoursEnd: string },
  now: Date = new Date(),
): boolean {
  if (!settings.quietHoursEnabled) return false;

  const start = toMinutes(settings.quietHoursStart);
  const end = toMinutes(settings.quietHoursEnd);
  const current = now.getHours() * 60 + now.getMinutes();

  if (start === end) return false;
  if (start < end) return current >= start && current < end;
  return current >= start || current < end;
}

/**
 * Maps a notification type to the preference that controls it.
 * Types without a matching preference are always delivered.
 */
export function notificationPreferenceFor(
  type: string,
): keyof Pick<
  UserSettingsRow,
  | "notifyLikes"
  | "notifyComments"
  | "notifyFollows"
  | "notifyMessages"
  | "notifyMentions"
  | "notifyStories"
> | null {
  switch (type) {
    case "like":
      return "notifyLikes";
    case "comment":
      return "notifyComments";
    case "follow":
      return "notifyFollows";
    case "message":
      return "notifyMessages";
    case "mention":
      return "notifyMentions";
    case "story":
    case "story_reaction":
      return "notifyStories";
    default:
      return null;
  }
}
