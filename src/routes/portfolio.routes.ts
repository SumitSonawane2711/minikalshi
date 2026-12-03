import { Router } from "express";
import { getPortfolioController } from "../controllers/portfolio.controller";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

router.get("/", requireAuth, getPortfolioController);

export default router;