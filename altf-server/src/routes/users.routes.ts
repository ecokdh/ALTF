import { Router } from "express";
import { isAuthenticated, requireAdmin } from "../middleware/auth.middleware";
import * as controller from "../controllers/users.controller";

// 내 정보(로그인 사용자) + 회원 관리(관리자)
const router = Router();
router.use(isAuthenticated);
router.put("/profile", controller.updateProfile);
router.delete("/account", controller.deactivate);
router.post("/alerts/test", controller.testAlert);
router.get("/all", requireAdmin, controller.list);
router.put("/:userId/type", requireAdmin, controller.changeType);
export default router;
