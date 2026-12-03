import { Router } from "express";
import { getUserFillsController } from "../controllers/fill.controller";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

router.get("/", requireAuth, getUserFillsController);

export default router;