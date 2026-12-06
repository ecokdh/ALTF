jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
jest.mock("../src/services/myProducts.service");
jest.mock("../src/services/admin.service");
jest.mock("../src/services/products.service");
jest.mock("../src/services/users.service");
jest.mock("../src/services/requests.service");
jest.mock("../src/services/events.service");
jest.mock("../src/services/conditionParser.service");
jest.mock("../src/services/conditionBatch.service");
import request from "supertest";
import createApp from "../src/app";
import { getSupabase } from "../src/config/supabase";
import * as myProducts from "../src/services/myProducts.service";
import * as admin from "../src/services/admin.service";
import * as products from "../src/services/products.service";
import type { ProfileRow } from "../src/types/database.types";

// 인증 미들웨어(401·403)와 라우팅만 검사합니다. 서비스는 가짜로 대체합니다.
const profile: ProfileRow = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "user@example.test",
  name: "사용자",
  avatar: "",
  provider: "email",
  user_type: "user",
  is_active: true,
  email_alerts: false,
  created_at: "2026-11-01",
  updated_at: "2026-11-01",
};
const profileQuery = {
  select: jest.fn().mockReturnThis(),
  eq: jest.fn().mockReturnThis(),
  maybeSingle: jest.fn(),
  update: jest.fn().mockReturnThis(),
  single: jest.fn(),
};
const client = {
  auth: { getUser: jest.fn() },
  from: jest.fn(() => profileQuery),
};
const app = createApp();
const asAdmin = () =>
  profileQuery.maybeSingle.mockResolvedValue({ data: { ...profile, user_type: "admin" }, error: null });

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getSupabase).mockReturnValue(client as unknown as ReturnType<typeof getSupabase>);
  client.auth.getUser.mockResolvedValue({ data: { user: { id: profile.id } }, error: null });
  profileQuery.maybeSingle.mockResolvedValue({ data: { ...profile }, error: null });
});

const userRoutes: [string, string][] = [
  ["get", "/api/auth/me"],
  ["get", "/api/my-products"],
  ["post", "/api/my-products"],
  ["put", "/api/my-products/1"],
  ["delete", "/api/my-products/1"],
  ["put", "/api/users/profile"],
  ["delete", "/api/users/account"],
  ["post", "/api/users/alerts/test"],
  ["get", "/api/requests/mine"],
  ["post", "/api/requests"],
];
const adminRoutes: [string, string][] = [
  ["get", "/api/admin/products"],
  ["post", "/api/admin/products"],
  ["put", "/api/admin/products/1"],
  ["delete", "/api/admin/products/1"],
  ["patch", "/api/admin/products/1/publish"],
  ["put", "/api/admin/products/1/conditions"],
  ["post", "/api/admin/fss/refresh"],
  ["post", "/api/admin/products/1/conditions/suggest"],
  ["get", "/api/admin/conditions/ai-fill"],
  ["post", "/api/admin/conditions/ai-fill"],
  ["get", "/api/admin/kpi"],
  ["get", "/api/users/all"],
  ["put", "/api/users/11111111-1111-4111-8111-111111111111/type"],
  ["get", "/api/requests"],
  ["post", "/api/requests/1/approve"],
  ["post", "/api/requests/1/reject"],
];

test.each([...userRoutes, ...adminRoutes])("비로그인 %s %s 요청은 401", async (method, url) => {
  const result = await request(app)[method as "get"](url);
  expect(result.status).toBe(401);
  expect(getSupabase).not.toHaveBeenCalled();
});

test.each(adminRoutes)("일반 사용자 %s %s 요청은 403", async (method, url) => {
  const result = await request(app)[method as "get"](url).set("Authorization", "Bearer user-token");
  expect(result.status).toBe(403);
  expect(result.body.error.message).toBe("관리자 권한이 필요합니다.");
});

test.each(adminRoutes)("관리자 %s %s 요청은 컨트롤러로 전달", async (method, url) => {
  asAdmin();
  const result = await request(app)[method as "get"](url).set("Authorization", "Bearer admin-token");
  expect([200, 201, 202, 204]).toContain(result.status);
});

test("GET /api/auth/me는 토큰으로 확인한 프로필을 camelCase로 돌려준다", async () => {
  const result = await request(app).get("/api/auth/me").set("Authorization", "Bearer user-token");
  expect(result.status).toBe(200);
  expect(result.body.data.user).toMatchObject({ id: profile.id, name: "사용자", userType: "user" });
  expect(client.auth.getUser).toHaveBeenCalledWith("user-token");
});

test("만료·위조 토큰은 401, 인증 서버 장애는 503, 비활성 계정은 403", async () => {
  client.auth.getUser.mockResolvedValueOnce({
    data: { user: null },
    error: { status: 401, message: "bad jwt" },
  });
  expect((await request(app).get("/api/auth/me").set("Authorization", "Bearer bad")).status).toBe(401);

  client.auth.getUser.mockResolvedValueOnce({
    data: { user: null },
    error: { status: 500, message: "down" },
  });
  expect((await request(app).get("/api/auth/me").set("Authorization", "Bearer x")).status).toBe(503);

  profileQuery.maybeSingle.mockResolvedValueOnce({ data: { ...profile, is_active: false }, error: null });
  expect((await request(app).get("/api/auth/me").set("Authorization", "Bearer x")).status).toBe(403);

  expect((await request(app).get("/api/auth/me").set("Authorization", "Token x")).status).toBe(401);
});

test("내 상품 API는 본문이 아닌 토큰의 사용자 id를 서비스에 넘긴다", async () => {
  jest.mocked(myProducts.createMyProduct).mockResolvedValue({ id: 9 } as never);
  const result = await request(app)
    .post("/api/my-products")
    .set("Authorization", "Bearer user-token")
    .send({ userId: "someone-else", amount: 1 });
  expect(result.status).toBe(201);
  expect(myProducts.createMyProduct).toHaveBeenCalledWith(profile.id, { userId: "someone-else", amount: 1 });

  const removed = await request(app).delete("/api/my-products/9").set("Authorization", "Bearer user-token");
  expect(removed.status).toBe(204);
  expect(myProducts.deleteMyProduct).toHaveBeenCalledWith(profile.id, "9");
});

test("관리자 상품 등록은 201과 새 id를 돌려준다", async () => {
  asAdmin();
  jest.mocked(admin.saveManualProduct).mockResolvedValue(42);
  jest.mocked(products.listAllProducts).mockResolvedValue([]);
  const result = await request(app).post("/api/admin/products").set("Authorization", "Bearer a").send({});
  expect(result.status).toBe(201);
  expect(result.body.data).toEqual({ id: 42 });
  expect(admin.saveManualProduct).toHaveBeenCalledWith(null, {});
});

test("제보·승인은 토큰의 사용자 id로 제보자·검토자를 정한다", async () => {
  asAdmin();
  const { createRequest } = jest.requireMock(
    "../src/services/requests.service",
  ) as typeof import("../src/services/requests.service");
  const { approveRequest } = jest.requireMock(
    "../src/services/requests.service",
  ) as typeof import("../src/services/requests.service");
  jest.mocked(createRequest).mockResolvedValue({ id: 1 } as never);
  await request(app).post("/api/requests").set("Authorization", "Bearer a").send({ submitterId: "x" });
  expect(createRequest).toHaveBeenCalledWith(profile.id, { submitterId: "x" });
  await request(app).post("/api/requests/3/approve").set("Authorization", "Bearer a").send({ note: "ok" });
  expect(approveRequest).toHaveBeenCalledWith("3", profile.id, { note: "ok" });
});

test("인기 상품은 로그인 없이 조회하고 /:id보다 먼저 매칭된다", async () => {
  jest.mocked(products.listPopular).mockResolvedValue([]);
  const result = await request(app).get("/api/products/popular");
  expect(result.status).toBe(200);
  expect(products.getProductById).not.toHaveBeenCalled();
});

describe("소셜 계정 연결 시 프로필 사진", () => {
  const withPicture = (picture: string) =>
    client.auth.getUser.mockResolvedValue({
      data: { user: { id: profile.id, user_metadata: { avatar_url: picture } } },
      error: null,
    });

  test("사진이 비어 있으면 구글 사진으로 한 번 채운다", async () => {
    withPicture("https://lh3.googleusercontent.com/a/photo");
    profileQuery.single.mockResolvedValue({
      data: { ...profile, avatar: "https://lh3.googleusercontent.com/a/photo" },
      error: null,
    });
    const result = await request(app).get("/api/auth/me").set("Authorization", "Bearer t");
    expect(profileQuery.update).toHaveBeenCalledWith({ avatar: "https://lh3.googleusercontent.com/a/photo" });
    expect(result.body.data.user.avatar).toBe("https://lh3.googleusercontent.com/a/photo");
  });

  test("이미 사진이 있거나 주소가 http(s)가 아니면 바꾸지 않는다", async () => {
    withPicture("https://lh3.googleusercontent.com/a/photo");
    profileQuery.maybeSingle.mockResolvedValue({
      data: { ...profile, avatar: "https://my.example/me.png" },
      error: null,
    });
    await request(app).get("/api/auth/me").set("Authorization", "Bearer t");
    withPicture("javascript:alert(1)");
    profileQuery.maybeSingle.mockResolvedValue({ data: { ...profile }, error: null });
    await request(app).get("/api/auth/me").set("Authorization", "Bearer t");
    expect(profileQuery.update).not.toHaveBeenCalled();
  });
});
