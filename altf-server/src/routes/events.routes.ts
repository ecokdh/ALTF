import { Router } from "express";
import { rateLimit } from "../middleware/rateLimit.middleware";
import * as controller from "../controllers/events.controller";

// 이용 지표 이벤트: 로그인 없이 기록하므로 IP당 1분에 60번으로 제한합니다.
const router = Router();
router.post("/", rateLimit({ limit: 60, windowMs: 60_000 }), controller.record);
export default router;
