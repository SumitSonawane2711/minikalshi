
import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import { approveMarketController, closeMarketController, createMarketController, getMarketByIdController, getMarketsController, getMyMarketsController, rejectMarketController, resolveMarketController } from "../controllers/market.controller";
import { requireAdmin } from "../middleware/role.middleware";
import { claimContractsController, mergeContractsController, splitContractsController } from "../controllers/trading.controller";
import { getOrderbookController } from "../controllers/orderbook.controller";

const router = Router();

router.post("/", requireAuth, createMarketController);
router.get("/", getMarketsController);
router.get("/my", requireAuth, getMyMarketsController);
router.get("/:marketId", getMarketByIdController);

// Admin protected routes
router.patch("/:marketId/approve", requireAuth, requireAdmin, approveMarketController);
router.patch("/:marketId/reject", requireAuth, requireAdmin, rejectMarketController);
router.patch("/:marketId/close", requireAuth, requireAdmin, closeMarketController);
router.patch("/:marketId/resolve", requireAuth, requireAdmin, resolveMarketController);
  
router.post("/:marketId/split", requireAuth, splitContractsController);
router.post("/:marketId/merge", requireAuth, mergeContractsController);
router.get(
    "/:marketId/orderbook",
    getOrderbookController
  );
  router.post(
    "/:marketId/claim",
    requireAuth,
    claimContractsController
  );

export default router;
