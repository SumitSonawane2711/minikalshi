
import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware";
import {
  onrampController,
  getWalletController,
} from "../controllers/wallet.controller";

const router = Router();

router.use(requireAuth);

router.post("/onramp", onrampController);
router.get("/", getWalletController);

export default router;
