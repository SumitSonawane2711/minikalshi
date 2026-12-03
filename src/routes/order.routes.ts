import { Router } from "express";
import { cancelOrderController, placeOrderController } from "../controllers/order.controller";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router();

router.post("/", requireAuth, placeOrderController);
router.post(
    "/:orderId/cancel",
    requireAuth,
    cancelOrderController
  );

export default router;