import request from "supertest";
import createApp from "../src/app";

const app = createApp();

describe("기본 앱 설정", () => {
  test("GET /health는 서버 상태를 알려준다", async () => {
    const response = await request(app).get("/health");
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  test("없는 경로는 404와 에러 형식으로 응답한다", async () => {
    const response = await request(app).get("/api/unknown");
    expect(response.status).toBe(404);
    expect(response.body.error.message).toBe("Resource not found");
  });

  test("허용한 클라이언트 주소에만 CORS 헤더를 준다", async () => {
    const allowed = await request(app).get("/health").set("Origin", "http://localhost:5173");
    expect(allowed.headers["access-control-allow-origin"]).toBe("http://localhost:5173");

    const blocked = await request(app).get("/health").set("Origin", "https://evil.example");
    expect(blocked.headers["access-control-allow-origin"]).toBeUndefined();
  });
});
