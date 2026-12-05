jest.mock("../src/services/products.service");
import request from "supertest";
import createApp from "../src/app";
import * as service from "../src/services/products.service";
import Product from "../src/models/product.model";
import HttpError from "../src/utils/httpError";

// HTTP 계층(라우팅·상태 코드·응답 형식)만 검사합니다. 서비스는 가짜로 대체합니다.
const app = createApp();
const sample = new Product({
  id: 1,
  productType: "savings",
  source: "manual",
  bankName: "A은행",
  productName: "A 적금",
  joinWay: ["인터넷"],
  joinMember: "",
  joinDeny: "1",
  specialCondition: "",
  maturityInterest: "",
  etcNote: "",
  maxLimit: null,
  disclosureMonth: "",
  syncedAt: null,
  isPublished: true,
  options: [{ saveTerm: 12, interestType: "S", reserveType: "S", baseRate: 3, maxRate: 3.5 }],
  conditions: [],
});

beforeEach(() => jest.resetAllMocks());

test("GET /api/products는 { data: [...] }로 응답하고 쿼리를 서비스에 넘긴다", async () => {
  jest.mocked(service.listProducts).mockResolvedValue([sample]);
  const response = await request(app).get("/api/products?type=savings&term=12");
  expect(response.status).toBe(200);
  expect(response.body.data[0]).toMatchObject({ id: 1, bankName: "A은행" });
  expect(service.listProducts).toHaveBeenCalledWith({ type: "savings", term: "12" });
});

test("서비스의 검증 오류는 400과 에러 메시지로 전달된다", async () => {
  jest
    .mocked(service.listProducts)
    .mockRejectedValue(new HttpError(400, "'type'은 deposit 또는 savings여야 합니다."));
  const response = await request(app).get("/api/products?type=loan");
  expect(response.status).toBe(400);
  expect(response.body.error.message).toContain("deposit 또는 savings");
});

test("GET /api/products/banks는 /:id보다 먼저 매칭된다", async () => {
  jest.mocked(service.listBanks).mockResolvedValue(["A은행"]);
  const response = await request(app).get("/api/products/banks");
  expect(response.status).toBe(200);
  expect(response.body.data).toEqual(["A은행"]);
  expect(service.getProductById).not.toHaveBeenCalled();
});

test("GET /api/products/:id 성공과 404", async () => {
  jest.mocked(service.getProductById).mockResolvedValueOnce(sample);
  const ok = await request(app).get("/api/products/1");
  expect(ok.status).toBe(200);
  expect(ok.body.data.productName).toBe("A 적금");

  jest.mocked(service.getProductById).mockRejectedValueOnce(new HttpError(404, "상품을 찾을 수 없습니다."));
  const missing = await request(app).get("/api/products/999");
  expect(missing.status).toBe(404);
  expect(missing.body.error.message).toBe("상품을 찾을 수 없습니다.");
});

test("DB 장애처럼 예상하지 못한 오류는 500", async () => {
  jest.mocked(service.listProducts).mockRejectedValue(new Error("boom"));
  const response = await request(app).get("/api/products");
  expect(response.status).toBe(500);
});
