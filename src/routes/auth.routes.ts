import { Router } from "express";
import { logoutController, meController, refreshController, signinController, signupController } from "../controllers/auth.controller";
import { requireAuth } from "../middleware/auth.middleware";

const router = Router()

router.post("/signup", signupController);
router.post("/signin", signinController);
router.post("/refresh", refreshController);
router.post("/logout", logoutController);
router.get("/me", requireAuth, meController);


export default router;