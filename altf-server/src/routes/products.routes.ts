import { Router } from "express";
import * as controller from "../controllers/products.controller";

// 상품 조회는 로그인 없이 누구나 사용할 수 있습니다.
// 상품 등록·우대조건 태깅·동기화 같은 관리자 API는 routes/admin.routes.ts에 있습니다.
const router = Router();
router.get("/", controller.list);
router.get("/banks", controller.banks);
router.get("/popular", controller.popular);
router.get("/source", controller.source);
router.get("/:id", controller.get);
export default router;
