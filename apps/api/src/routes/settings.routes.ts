import { Router } from "express";

import {
  blockUser,
  changePassword,
  deleteAccount,
  exportData,
  getBlockedUsers,
  getSessions,
  getSettings,
  revokeOtherSessions,
  revokeSession,
  unblockUser,
  updateSettings,
} from "../controllers/settings.controller.js";
import { requireAuth } from "../middleware/require-auth.js";
import { validateBody } from "../middleware/validate.js";
import {
  changePasswordSchema,
  deleteAccountSchema,
  updateSettingsSchema,
} from "../schemas/settings.schema.js";

export const settingsRouter = Router();

// All settings endpoints are private to the signed-in account.
settingsRouter.use("/settings", requireAuth);

settingsRouter.get("/settings", getSettings);
settingsRouter.patch("/settings", validateBody(updateSettingsSchema), updateSettings);

settingsRouter.get("/settings/blocked", getBlockedUsers);
settingsRouter.post("/settings/blocked/:userId", blockUser);
settingsRouter.delete("/settings/blocked/:userId", unblockUser);

settingsRouter.get("/settings/sessions", getSessions);
// Revoke every other device (the current one stays signed in).
settingsRouter.delete("/settings/sessions", revokeOtherSessions);
settingsRouter.delete("/settings/sessions/:id", revokeSession);

settingsRouter.post("/settings/password", validateBody(changePasswordSchema), changePassword);

settingsRouter.get("/settings/export", exportData);
settingsRouter.delete(
  "/settings/account",
  validateBody(deleteAccountSchema),
  deleteAccount,
);
