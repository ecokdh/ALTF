jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
jest.mock("../src/services/fss.service");
import { getSupabase } from "../src/config/supabase";
import * as admin from "../src/services/admin.service";
import { listAllProducts } from "../src/services/products.service";
import { fetchFssProducts } from "../src/services/fss.service";
import { resetFssCatalog } from "../src/services/fssCatalog.service";
import { createFakeSupabase, sampleTables } from "./helpers/fakeSupabase";

let fake: ReturnType<typeof createFakeSupabase>;
beforeEach(() => {
  jest.clearAllMocks();
  fake = createFakeSupabase(sampleTables());
  jest.mocked(getSupabase).mockReturnValue(fake as unknown as ReturnType<typeof getSupabase>);
});

const manual = (overrides: Record<string, unknown> = {}) => ({
  productType: "savings",
  bankName: " 정책상품 ",
  productName: "청년 적금",
  maxLimit: "700000",
  options: [{ saveTerm: 60, interestType: "S", reserveType: "F", baseRate: 4.5, maxRate: 6 }],
  conditions: [{ label: "소득 우대", rate: 0.5 }],
  ...overrides,
});

describe("직접 등록 상품 입력 검증", () => {
  test("올바른 입력을 SQL 함수 형식으로 정리한다", () => {
    expect(admin.parseManualProduct(manual())).toMatchObject({
      bankName: "정책상품",
      joinDeny: "1",
      maxLimit: 700000,
      options: [{ saveTerm: 60, interestType: "S", reserveType: "F", baseRate: 4.5, maxRate: 6 }],
      conditions: [{ label: "소득 우대", rate: 0.5 }],
    });
  });

  test("예금은 적립방식을 비우고, 적금은 적립방식이 필요하다", () => {
    const deposit = admin.parseManualProduct(
      manual({
        productType: "deposit",
        options: [{ saveTerm: 12, interestType: "S", reserveType: "S", maxRate: 3 }],
      }),
    );
    expect(deposit.options[0]).toEqual({
      saveTerm: 12,
      interestType: "S",
      reserveType: "",
      baseRate: null,
      maxRate: 3,
    });
    expect(() =>
      admin.parseManualProduct(
        manual({ options: [{ saveTerm: 12, interestType: "S", reserveType: "", maxRate: 3 }] }),
      ),
    ).toThrow("적립방식");
  });

  test.each([
    ["옵션 없음", { options: [] }, "1개 이상"],
    [
      "최고금리 < 기본금리",
      { options: [{ saveTerm: 12, interestType: "S", reserveType: "S", baseRate: 4, maxRate: 3 }] },
      "기본금리보다",
    ],
    [
      "중복 옵션",
      {
        options: [
          { saveTerm: 12, interestType: "S", reserveType: "S", maxRate: 3 },
          { saveTerm: 12, interestType: "S", reserveType: "S", maxRate: 3.1 },
        ],
      },
      "중복",
    ],
    ["우대금리 0", { conditions: [{ label: "x", rate: 0 }] }, "rate"],
    [
      "우대조건 11개",
      { conditions: Array.from({ length: 11 }, () => ({ label: "x", rate: 0.1 })) },
      "10개 이하",
    ],
    ["상품 종류", { productType: "loan" }, "deposit 또는 savings"],
  ])("%s → 400", (_name, overrides, message) => {
    expect(() => admin.parseManualProduct(manual(overrides))).toThrow(message as string);
  });
});

describe("관리자 작업", () => {
  test("상품 저장·우대조건 태깅은 SQL 함수(트랜잭션) 하나로 호출한다", async () => {
    await admin.saveManualProduct(null, manual());
    expect(fake.rpc).toHaveBeenCalledWith(
      "altf_save_manual_product",
      expect.objectContaining({
        p_id: null,
        p_product: expect.objectContaining({ productName: "청년 적금" }),
      }),
    );
    expect(await admin.replaceConditions("5", { conditions: [{ label: "급여이체", rate: 0.3 }] })).toBe(1);
    await expect(admin.saveManualProduct("abc", manual())).rejects.toMatchObject({ statusCode: 400 });
  });

  test("관리자 목록에는 숨긴 상품도 나온다 (금감원 인증키가 없으면 직접 등록 상품만)", async () => {
    const all = await listAllProducts({});
    expect(all.map((p) => [p.id, p.isPublished])).toEqual([
      [1, true],
      [2, true],
      [3, true],
      [4, false],
    ]);
  });

  test("노출 여부를 바꾼다", async () => {
    expect(await admin.setPublished("4", { isPublished: true })).toEqual({ id: 4, isPublished: true });
    await expect(admin.setPublished("4", { isPublished: "yes" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(admin.setPublished("99", { isPublished: true })).rejects.toMatchObject({ statusCode: 404 });
  });

  test("직접 등록 상품만 삭제할 수 있다 (공시 상품은 숨김)", async () => {
    await expect(admin.deleteManualProduct("5")).rejects.toMatchObject({ statusCode: 404 });
    await admin.deleteManualProduct("4");
    expect(fake.tables.products!.map((p) => p.id)).toEqual([1, 2, 3, 5, 6]);
  });

  test("금감원 다시 불러오기: 인증키가 없으면 503, 있으면 받아서 개수만 알려 주고 새 코드만 등록한다", async () => {
    const previous = process.env.FSS_API_KEY;
    try {
      delete process.env.FSS_API_KEY;
      await expect(admin.refreshFss()).rejects.toMatchObject({ statusCode: 503 });

      process.env.FSS_API_KEY = "test-key";
      resetFssCatalog();
      const item = {
        finCoNo: "0099",
        joinWay: "",
        joinMember: "",
        joinDeny: "1" as const,
        specialCondition: "",
        maturityInterest: "",
        etcNote: "",
        maxLimit: null,
        disclosureMonth: "202611",
        bankName: "실제은행",
        productName: "실제 상품",
        options: [],
      };
      jest
        .mocked(fetchFssProducts)
        .mockImplementation(async (type) => [{ ...item, productType: type, finPrdtCd: `${type}-1` }]);
      const result = await admin.refreshFss();
      expect(result).toMatchObject({ deposit: 1, savings: 1 });
      expect(fetchFssProducts).toHaveBeenCalledWith("deposit", "test-key");
      // DB에는 코드만 (이름·금리 없음)
      expect(fake.rpc).toHaveBeenCalledWith("altf_register_fss_codes", {
        p_codes: [
          { productType: "deposit", finCoNo: "0099", finPrdtCd: "deposit-1" },
          { productType: "savings", finCoNo: "0099", finPrdtCd: "savings-1" },
        ],
      });
      const added = fake.tables.products!.filter((p) => p.fin_co_no === "0099");
      expect(added.map((p) => [p.source, p.product_name])).toEqual([
        ["fss", ""],
        ["fss", ""],
      ]);

      jest.mocked(fetchFssProducts).mockRejectedValue(new Error("timeout"));
      await expect(admin.refreshFss()).rejects.toMatchObject({ statusCode: 502 });
    } finally {
      if (previous === undefined) delete process.env.FSS_API_KEY;
      else process.env.FSS_API_KEY = previous;
      resetFssCatalog();
    }
  });
});
