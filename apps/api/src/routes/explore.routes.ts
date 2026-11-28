import { Router } from "express";
import { getPopularHashtags, getSidebarConfig } from "../controllers/explore.controller.js";
import { optionalAuth } from "../middleware/optional-auth.js";

export const exploreRouter = Router();

exploreRouter.get("/explore/hashtags", optionalAuth, getPopularHashtags);
exploreRouter.get("/sidebar", optionalAuth, getSidebarConfig);
