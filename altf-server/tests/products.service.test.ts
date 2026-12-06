jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
jest.mock("../src/services/fssCatalog.service", () => ({
  ...jest.requireActual("../src/services/fssCatalog.service"),
  getFssCatalog: jest.fn(),
}));
import { getSupabase } from "../src/config/supabase";
import * as service from "../src/services/products.service";
import { getFssCatalog, type FssCatalog } from "../src/services/fssCatalog.service";
import type { FssProductInput } from "../src/types/product.types";
import { createFakeSupabase, sampleTables } from "./helpers/fakeSupabase";

let fake: ReturnType<typeof createFakeSupabase>;
const disabled: FssCatalog = { status: "disabled", products: [], fetchedAt: null, error: null };
beforeEach(() => {
  fake = createFakeSupabase(sampleTables());
  jest.mocked(getSupabase).mockReturnValue(fake as unknown as ReturnType<typeof getSupabase>);
  jest.mocked(getFssCatalog).mockResolvedValue(disabled);
});

// 금감원에서 실시간으로 받은 공시 상품 (DB 행 5·6과 코드가 같음)
const live = (overrides: Partial<FssProductInput> = {}): FssProductInput => ({
  productType: "deposit",
  finCoNo: "0010002",
  finPrdtCd: "FSS-DEP",
  bankName: "실제은행",
  productName: "실제 정기예금",
  joinWay: "인터넷,스마트폰",
  joinMember: "실명의 개인",
  joinDeny: "1",
  specialCondition: "급여이체 시 0.2%p",
  maturityInterest: "",
  etcNote: "",
  maxLimit: null,
  disclosureMonth: "202611",
  options: [{ saveTerm: 12, interestType: "S", reserveType: "", baseRate: 3.1, maxRate: 3.3 }],
  ...overrides,
});
const liveCatalog = (products: FssProductInput[], status: FssCatalog["status"] = "live"): FssCatalog => ({
  status,
  products,
  fetchedAt: "2026-12-06T01:00:00.000Z",
  error: null,
});
const hiddenLive = live({
  productType: "savings",
  finCoNo: "0010001",
  finPrdtCd: "FSS-SAV",
  productName: "숨긴 공시 적금",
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

describe("getProductById / listBanks", () => {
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
});

describe("금감원 공시 상품 (실시간 조회 + 우리 쪽 정보)", () => {
  beforeEach(() => {
    fake.tables.preferential_conditions!.push({
      id: 200,
      product_id: 6,
      label: "급여이체",
      rate: "0.20",
      sort_order: 1,
      created_at: "",
    });
    jest.mocked(getFssCatalog).mockResolvedValue(liveCatalog([live(), hiddenLive]));
  });

  test("목록에 금감원 정보와 DB 번호·정리한 우대조건을 합쳐 보여 주고, 숨긴 공시 상품은 뺀다", async () => {
    const products = await service.listProducts({});
    expect(products.map((p) => p.id)).toEqual([1, 2, 3, 6]);
    const fss = products.find((p) => p.id === 6)!;
    expect(fss).toMatchObject({
      source: "fss",
      bankName: "실제은행",
      productName: "실제 정기예금",
      joinWay: ["인터넷", "스마트폰"],
      disclosureMonth: "202611",
      syncedAt: "2026-12-06T01:00:00.000Z",
      conditions: [{ id: 200, label: "급여이체", rate: 0.2 }],
    });
    expect(fss.options[0]!.maxRate).toBe(3.3);
  });

  test("종류·은행·기간 필터가 공시 상품에도 적용되고, 은행 목록에도 들어간다", async () => {
    expect((await service.listProducts({ type: "deposit" })).map((p) => p.id)).toEqual([3, 6]);
    expect((await service.listProducts({ bank: "실제은행" })).map((p) => p.id)).toEqual([6]);
    expect((await service.listProducts({ type: "deposit", term: "24" })).map((p) => p.id)).toEqual([]);
    // 한국어 정렬에서는 한글이 영문보다 앞에 옵니다.
    expect(await service.listBanks()).toEqual(["실제은행", "A은행", "B저축은행"]);
  });

  test("관리자 목록에는 숨긴 공시 상품도 나온다", async () => {
    const all = await service.listAllProducts({});
    expect(all.map((p) => [p.id, p.isPublished])).toEqual([
      [1, true],
      [2, true],
      [3, true],
      [4, false],
      [5, false],
      [6, true],
    ]);
    expect(all.find((p) => p.id === 5)!.productName).toBe("숨긴 공시 적금");
  });

  test("DB에 코드가 등록되지 않은 공시 상품은 번호가 없으므로 보여 주지 않는다", async () => {
    jest.mocked(getFssCatalog).mockResolvedValue(liveCatalog([live({ finPrdtCd: "NEW" })]));
    expect((await service.listProducts({})).map((p) => p.id)).toEqual([1, 2, 3]);
  });

  test("공시 상품 상세는 금감원 최신 정보로, 지금 공시되지 않으면 404, 금감원 장애면 503", async () => {
    const detail = await service.getProductById("6");
    expect(detail.productName).toBe("실제 정기예금");
    expect(detail.conditions).toEqual([{ id: 200, label: "급여이체", rate: 0.2 }]);

    jest.mocked(getFssCatalog).mockResolvedValue(liveCatalog([]));
    await expect(service.getProductById("6")).rejects.toMatchObject({ statusCode: 404 });
    jest
      .mocked(getFssCatalog)
      .mockResolvedValue({ ...liveCatalog([]), status: "unavailable", fetchedAt: null });
    await expect(service.getProductById("6")).rejects.toMatchObject({ statusCode: 503 });
    await expect(service.getProductById("5")).rejects.toMatchObject({ statusCode: 404 }); // 숨김
  });

  test("금감원을 부를 수 없으면 직접 등록 상품만 보여 준다", async () => {
    jest.mocked(getFssCatalog).mockResolvedValue(disabled);
    expect((await service.listProducts({})).map((p) => p.id)).toEqual([1, 2, 3]);
  });

  test("출처 표시: 약관 제9조 ④ 문구, 공시월, 받은 시각", async () => {
    expect(await service.getSourceStatus()).toEqual({
      status: "live",
      fetchedAt: "2026-12-06T01:00:00.000Z",
      disclosureMonth: "202611",
      productCount: 2,
      attribution: "금융상품통합비교공시시스템(금융감독원) 금융회사 상품정보",
    });
  });
});
