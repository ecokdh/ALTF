import { Router } from "express";
import { isAuthenticated } from "../middleware/auth.middleware";
import * as controller from "../controllers/auth.controller";
import { createAuthProvidersReader } from "../services/auth-providers.service";
import asyncHandler from "../utils/asyncHandler";

// 앱마다 공급자 설정 캐시를 따로 두도록 라우터를 함수로 만듭니다.
export default function createAuthRouter() {
  const router = Router();
  const readProviders = createAuthProvidersReader();
  // 가입·로그인·소셜 로그인·로그아웃은 브라우저의 Supabase Auth SDK가 담당합니다.
  // 서버는 로그인 화면이 버튼을 켤지 정하도록 "사용 가능 여부"만 알려 줍니다. (키·Client ID는 반환하지 않음)
  router.get(
    "/providers",
    asyncHandler(async (_req, res) => {
      res.set("Cache-Control", "no-store").json({ data: await readProviders() });
    }),
  );
  router.get("/me", isAuthenticated, controller.me);
  return router;
}
