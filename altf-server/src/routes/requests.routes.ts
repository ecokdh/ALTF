import { Router } from "express";
import { isAuthenticated, requireAdmin } from "../middleware/auth.middleware";
import * as controller from "../controllers/requests.controller";

// 상품 제보·정정 요청: 로그인 사용자는 보내고 자기 것을 보며, 관리자는 검토합니다.
const router = Router();
router.use(isAuthenticated);
router.get("/mine", controller.mine);
router.post("/", controller.create);
router.get("/", requireAdmin, controller.list);
router.post("/:id/approve", requireAdmin, controller.approve);
router.post("/:id/reject", requireAdmin, controller.reject);
export default router;
