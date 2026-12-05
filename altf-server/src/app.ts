import express, { type Express } from "express";
import cors from "cors";
import notFound from "./middleware/notFound.middleware";
import errorHandler from "./middleware/error.middleware";
import productsRouter from "./routes/products.routes";
import createAuthRouter from "./routes/auth.routes";
import myProductsRouter from "./routes/myProducts.routes";
import adminRouter from "./routes/admin.routes";
import usersRouter from "./routes/users.routes";
import requestsRouter from "./routes/requests.routes";
import eventsRouter from "./routes/events.routes";

export default function createApp(): Express {
  const app = express();
  // Render·Vercel 같은 배포 환경은 프록시 한 단계를 거칩니다. 실제 사용자 IP로 요청 횟수를 제한하기 위해 설정합니다.
  app.set("trust proxy", 1);

  // 허용할 프론트엔드 주소만 CORS로 열어 둡니다. (Vercel 배포 주소는 CLIENT_URL에 추가)
  const origins = (process.env.CLIENT_URL ?? "http://localhost:5173,http://127.0.0.1:5173")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin: origins,
      allowedHeaders: ["Content-Type", "Authorization"],
      credentials: false,
    }),
  );
  app.use(express.json({ limit: "100kb" }));

  // Render 헬스 체크와 클라이언트 연결 확인용
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/products", productsRouter);
  app.use("/api/auth", createAuthRouter());
  app.use("/api/my-products", myProductsRouter);
  app.use("/api/admin", adminRouter);
  app.use("/api/users", usersRouter);
  app.use("/api/requests", requestsRouter);
  app.use("/api/events", eventsRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
