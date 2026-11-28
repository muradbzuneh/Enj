import { Router } from "express";
import {
  getStories,
  createStory,
  markStoryViewed,
  getStoryViewers,
  deleteStory,
} from "../controllers/story.controller.js";
import { requireAuth } from "../middleware/require-auth.js";
import { optionalAuth } from "../middleware/optional-auth.js";
import { validateBody } from "../middleware/validate.js";
import { createStorySchema } from "../schemas/story.schema.js";

export const storyRouter = Router();

storyRouter.get("/stories", optionalAuth, getStories);
storyRouter.post("/stories", requireAuth, validateBody(createStorySchema), createStory);
storyRouter.post("/stories/:storyId/view", requireAuth, markStoryViewed);
storyRouter.get("/stories/:storyId/views", requireAuth, getStoryViewers);
storyRouter.delete("/stories/:storyId", requireAuth, deleteStory);
