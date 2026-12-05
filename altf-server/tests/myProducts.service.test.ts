jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
import { getSupabase } from "../src/config/supabase";
import { addMonths } from "../src/models/myProduct.model";
import * as service from "../src/services/myProducts.service";
import { createFakeSupabase, sampleTables, USER_A, USER_B } from "./helpers/fakeSupabase";

let fake: ReturnType<typeof createFakeSupabase>;
beforeEach(() => {
  fake = createFakeSupabase(sampleTables());
  jest.mocked(getSupabase).mockReturnValue(fake as unknown as ReturnType<typeof getSupabase>);
});

const body = (overrides: Record<string, unknown> = {}) => ({
  productId: 1,
  amount: 300000,
  appliedRate: 3.3,
  months: 12,
  interestType: "S",
  taxType: "normal",
  startDate: "2026-11-30",
  memo: "월급날 자동이체",
  ...overrides,
});

describe("만기일 계산 (addMonths)", () => {
  test("가입일 + 개월 수", () => {
    expect(addMonths("2026-01-15", 12)).toBe("2027-01-15");
    expect(addMonths("2026-11-30", 3)).toBe("2027-02-28"); // 2월에 30일이 없으면 말일
    expect(addMonths("2027-11-30", 3)).toBe("2028-02-29"); // 윤년
  });
});

describe("내 상품 목록", () => {
  test("로그인한 사용자의 기록만, camelCase와 만기일을 붙여 돌려준다", async () => {
    const list = await service.listMyProducts(USER_A);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: 1,
      productName: "상품 1",
      appliedRate: 3.3,
      startDate: "2026-03-31",
      maturityDate: "2027-03-31",
    });
    expect(list[0]).not.toHaveProperty("userId");
  });
});

describe("내 상품 등록", () => {
  test("productId가 있으면 상품 이름·은행·종류를 DB 값으로 저장한다", async () => {
    const created = await service.createMyProduct(
      USER_A,
      body({ productName: "가짜 이름", bankName: "가짜 은행", productType: "deposit" }),
    );
    expect(created).toMatchObject({
      productId: 1,
      productName: "상품 1",
      bankName: "A은행",
      productType: "savings",
      maturityDate: "2027-11-30",
      memo: "월급날 자동이체",
    });
    expect(fake.tables.my_products!.at(-1)!.user_id).toBe(USER_A);
  });

  test("목록에 없는 상품은 직접 입력한다", async () => {
    const created = await service.createMyProduct(
      USER_A,
      body({ productId: null, productType: "deposit", bankName: "Z은행", productName: "직접 입력 예금" }),
    );
    expect(created).toMatchObject({ productId: null, bankName: "Z은행", productType: "deposit" });
  });

  test("숨긴 상품·없는 상품은 404, 잘못된 값은 400", async () => {
    await expect(service.createMyProduct(USER_A, body({ productId: 4 }))).rejects.toMatchObject({
      statusCode: 404,
    });
    await expect(service.createMyProduct(USER_A, body({ amount: 0 }))).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(service.createMyProduct(USER_A, body({ months: 1.5 }))).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(service.createMyProduct(USER_A, body({ taxType: "foo" }))).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(service.createMyProduct(USER_A, body({ startDate: "2026-02-30" }))).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(
      service.createMyProduct(
        USER_A,
        body({ productId: undefined, productType: "savings", bankName: "", productName: "x" }),
      ),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});

describe("내 상품 수정·삭제 (소유자 확인)", () => {
  test("내 기록은 수정할 수 있다", async () => {
    const updated = await service.updateMyProduct(
      USER_A,
      "1",
      body({ appliedRate: 3.5, months: 24, startDate: "2026-03-31" }),
    );
    expect(updated).toMatchObject({ appliedRate: 3.5, months: 24, maturityDate: "2028-03-31" });
  });

  test("다른 사람의 기록은 수정·삭제할 수 없고 404로 숨긴다", async () => {
    await expect(service.updateMyProduct(USER_A, "2", body())).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.deleteMyProduct(USER_A, "2")).rejects.toMatchObject({ statusCode: 404 });
    expect(fake.tables.my_products!.find((row) => row.id === 2)!.product_name).toBe("B의 예금");
  });

  test("삭제하면 목록에서 사라진다", async () => {
    await service.deleteMyProduct(USER_B, "2");
    expect(await service.listMyProducts(USER_B)).toEqual([]);
  });
});
