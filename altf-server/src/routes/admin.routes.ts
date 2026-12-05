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
router.post("/sync", controller.sync);
router.get("/kpi", eventsController.kpi);
export default router;
