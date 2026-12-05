jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
import { getSupabase } from "../src/config/supabase";
import * as service from "../src/services/products.service";
import { createFakeSupabase, sampleTables } from "./helpers/fakeSupabase";

let fake: ReturnType<typeof createFakeSupabase>;
beforeEach(() => {
  fake = createFakeSupabase(sampleTables());
  jest.mocked(getSupabase).mockReturnValue(fake as unknown as ReturnType<typeof getSupabase>);
});

describe("parseFilters", () => {
  test("올바른 쿼리를 필터로 바꾼다", () => {
    expect(service.parseFilters({ type: "savings", term: "12", bank: " A은행 " })).toEqual({
      type: "savings",
      term: 12,
      bank: "A은행",
    });
  });
  test("잘못된 상품 종류·기간은 400", () => {
    expect(() => service.parseFilters({ type: "loan" })).toThrow("deposit 또는 savings");
    expect(() => service.parseFilters({ term: "0" })).toThrow("term");
    expect(() => service.parseFilters({ term: "1.5" })).toThrow("term");
  });
});

describe("listProducts", () => {
  test("노출 중인 상품만 camelCase로, 옵션·우대조건과 함께 돌려준다", async () => {
    const products = await service.listProducts({});
    expect(products.map((p) => p.id)).toEqual([1, 2, 3]); // 숨김 상품 4 제외

    const first = products[0]!;
    expect(first.bankName).toBe("A은행");
    expect(first.joinWay).toEqual(["인터넷", "스마트폰"]);
    // 기간순 정렬 + 문자열 numeric → 숫자
    expect(first.options).toEqual([
      { saveTerm: 12, interestType: "S", reserveType: "S", baseRate: 3, maxRate: 3.5 },
      { saveTerm: 24, interestType: "S", reserveType: "S", baseRate: 3.1, maxRate: 3.6 },
    ]);
    // sort_order 순서
    expect(first.conditions).toEqual([
      { id: 100, label: "급여이체", rate: 0.3 },
      { id: 101, label: "카드 실적", rate: 0.2 },
    ]);
  });

  test("상품 종류·기간·은행으로 거른다", async () => {
    expect((await service.listProducts({ type: "deposit" })).map((p) => p.id)).toEqual([3]);
    expect((await service.listProducts({ type: "savings", term: "12" })).map((p) => p.id)).toEqual([1]);
    expect((await service.listProducts({ bank: "B저축은행" })).map((p) => p.id)).toEqual([2]);
  });

  test("조건에 맞는 상품이 없으면 빈 배열", async () => {
    expect(await service.listProducts({ bank: "없는은행" })).toEqual([]);
  });
});

describe("getProductById / listBanks / syncFssProducts", () => {
  test("상품 상세를 돌려준다", async () => {
    const product = await service.getProductById("3");
    expect(product.productType).toBe("deposit");
    expect(product.options[0]!.interestType).toBe("M");
  });

  test("없거나 숨긴 상품은 404, 형식이 틀린 id는 400", async () => {
    await expect(service.getProductById("99")).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.getProductById("4")).rejects.toMatchObject({ statusCode: 404 });
    await expect(service.getProductById("abc")).rejects.toMatchObject({ statusCode: 400 });
  });

  test("은행 목록은 중복 없이 가나다순", async () => {
    expect(await service.listBanks()).toEqual(["A은행", "B저축은행"]);
  });

  test("동기화는 SQL 함수 하나(트랜잭션)로 호출한다", async () => {
    const saved = await service.syncFssProducts([
      {
        productType: "savings",
        finCoNo: "1",
        finPrdtCd: "X",
        bankName: "A은행",
        productName: "X",
        joinWay: "",
        joinMember: "",
        joinDeny: "1",
        specialCondition: "",
        maturityInterest: "",
        etcNote: "",
        maxLimit: null,
        disclosureMonth: "202611",
        options: [{ saveTerm: 12, interestType: "S", reserveType: "S", baseRate: 3, maxRate: 3.5 }],
      },
    ]);
    expect(saved).toBe(1);
    expect(fake.rpc).toHaveBeenCalledWith("altf_sync_fss_products", expect.any(Object));
  });
});
