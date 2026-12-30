import { z } from "zod";

const audience = z.enum(["everyone", "followers", "no_one"]);
const aiTone = z.enum(["growth", "creative", "analytical", "friendly"]);
const clockTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must be in HH:MM format");

export const updateSettingsSchema = z
  .object({
    privateAccount: z.boolean().optional(),
    whoCanMessage: audience.optional(),
    whoCanComment: audience.optional(),
    showActivityStatus: z.boolean().optional(),
    allowMentions: z.boolean().optional(),
    allowTags: z.boolean().optional(),

    notifyLikes: z.boolean().optional(),
    notifyComments: z.boolean().optional(),
    notifyFollows: z.boolean().optional(),
    notifyMessages: z.boolean().optional(),
    notifyMentions: z.boolean().optional(),
    notifyStories: z.boolean().optional(),
    quietHoursEnabled: z.boolean().optional(),
    quietHoursStart: clockTime.optional(),
    quietHoursEnd: clockTime.optional(),

    autoplayVideos: z.boolean().optional(),
    dataSaver: z.boolean().optional(),

    aiChatbotEnabled: z.boolean().optional(),
    aiChatbotTone: aiTone.optional(),
  })
  .strict();

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z
    .string()
    .min(8, "New password must contain at least 8 characters")
    .max(128, "New password is too long"),
  revokeOtherSessions: z.boolean().optional(),
});

export const deleteAccountSchema = z.object({
  password: z.string().optional(),
  /** Typed confirmation, guards against an accidental click. */
  confirm: z.literal("DELETE"),
});

export const blockUserSchema = z.object({
  userId: z.string().min(1),
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
