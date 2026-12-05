import { Router } from "express";
import { isAuthenticated } from "../middleware/auth.middleware";
import * as controller from "../controllers/myProducts.controller";

// 내 상품(만기 관리)은 로그인한 사용자만 사용할 수 있습니다.
const router = Router();
router.use(isAuthenticated);
router.get("/", controller.list);
router.post("/", controller.create);
router.put("/:id", controller.update);
router.delete("/:id", controller.remove);
export default router;
