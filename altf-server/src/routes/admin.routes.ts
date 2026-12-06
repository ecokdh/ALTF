import { Router } from "express";
import { isAuthenticated, requireAdmin } from "../middleware/auth.middleware";
import * as controller from "../controllers/admin.controller";
import * as eventsController from "../controllers/events.controller";

// 관리자 API: 로그인(401) → 관리자 권한(403) 순서로 검사합니다.
const router = Router();
router.use(isAuthenticated, requireAdmin);
router.get("/products", controller.listProducts);
router.post("/products", controller.createProduct);
router.put("/products/:id", controller.updateProduct);
router.delete("/products/:id", controller.deleteProduct);
router.patch("/products/:id/publish", controller.setPublished);
router.put("/products/:id/conditions", controller.replaceConditions);
// AI 분석은 비용이 드는 외부 호출이라 관리자만, 저장 없이 초안만 돌려줍니다.
router.post("/products/:id/conditions/suggest", controller.suggestConditions);
// 아직 정리되지 않은 상품만 한 번에 AI로 정리해 저장합니다. (백그라운드 실행, GET으로 진행 상황 확인)
router.get("/conditions/ai-fill", controller.conditionBatchStatus);
router.post("/conditions/ai-fill", controller.startConditionBatch);
router.post("/fss/refresh", controller.refreshFss);
router.get("/kpi", eventsController.kpi);
export default router;
