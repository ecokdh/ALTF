import {
  fetchFssProducts,
  normalizeFss,
  type FssBaseItem,
  type FssOptionItem,
} from "../src/services/fss.service";

// 금감원 적금 API 응답 형식을 본뜬 고정 데이터 (네트워크·인증키 없이 검사)
const base = (overrides: Partial<FssBaseItem> = {}): FssBaseItem => ({
  dcls_month: "202611",
  fin_co_no: "0010001",
  fin_prdt_cd: "SAV01",
  kor_co_nm: "A은행",
  fin_prdt_nm: "A 적금",
  join_way: "인터넷,스마트폰",
  mtrt_int: "만기 후 1개월 이내 기본금리의 50%",
  spcl_cnd: "1. 급여이체 0.3%p",
  join_deny: "1",
  join_member: "실명의 개인",
  etc_note: "",
  max_limit: 1000000,
  ...overrides,
});
const option = (overrides: Partial<FssOptionItem> = {}): FssOptionItem => ({
  fin_co_no: "0010001",
  fin_prdt_cd: "SAV01",
  intr_rate_type: "S",
  rsrv_type: "S",
  save_trm: "12",
  intr_rate: 3.0,
  intr_rate2: 3.5,
  ...overrides,
});

describe("normalizeFss", () => {
  test("기본 정보와 금리 옵션을 상품별로 묶는다", () => {
    const [product, ...rest] = normalizeFss(
      [base()],
      [option({ save_trm: "24", intr_rate2: 3.6 }), option()],
      "savings",
    );
    expect(rest).toHaveLength(0);
    expect(product).toMatchObject({
      productType: "savings",
      bankName: "A은행",
      productName: "A 적금",
      maxLimit: 1000000,
      disclosureMonth: "202611",
    });
    // 기간 오름차순 정렬, 문자열 기간을 숫자로 변환
    expect(product!.options.map((o) => o.saveTerm)).toEqual([12, 24]);
    expect(product!.options[0]).toEqual({
      saveTerm: 12,
      interestType: "S",
      reserveType: "S",
      baseRate: 3.0,
      maxRate: 3.5,
    });
  });

  test("같은 상품이 여러 공시월로 오면 최신 공시월을 쓴다", () => {
    const products = normalizeFss(
      [base({ dcls_month: "202610", fin_prdt_nm: "옛 이름" }), base({ fin_prdt_nm: "새 이름" })],
      [option()],
      "savings",
    );
    expect(products).toHaveLength(1);
    expect(products[0]!.productName).toBe("새 이름");
  });

  test("최고금리가 없으면 기본금리로 대신하고, 둘 다 없거나 형식이 틀린 옵션은 버린다", () => {
    const [product] = normalizeFss(
      [base()],
      [
        option({ intr_rate2: null }),
        option({ save_trm: "6", intr_rate: null, intr_rate2: null }),
        option({ save_trm: "abc" }),
        option({ save_trm: "36", intr_rate_type: "X" }),
      ],
      "savings",
    );
    expect(product!.options).toEqual([
      { saveTerm: 12, interestType: "S", reserveType: "S", baseRate: 3.0, maxRate: 3.0 },
    ]);
  });

  test("금리 옵션이 하나도 없는 상품은 비교할 수 없으므로 제외한다", () => {
    expect(normalizeFss([base()], [], "savings")).toEqual([]);
  });

  test("예금은 적립방식이 없고, 알 수 없는 가입제한·한도는 기본값으로 정리한다", () => {
    const [product] = normalizeFss(
      [base({ join_deny: "9", max_limit: null, spcl_cnd: null })],
      [option({ rsrv_type: undefined })],
      "deposit",
    );
    expect(product!.joinDeny).toBe("1");
    expect(product!.maxLimit).toBeNull();
    expect(product!.specialCondition).toBe("");
    expect(product!.options[0]!.reserveType).toBe("");
  });
});

describe("fetchFssProducts", () => {
  const ok = (result: unknown) => ({ ok: true, status: 200, json: async () => ({ result }) });

  test("은행·저축은행의 모든 페이지를 모아 정규화한다", async () => {
    const urls: string[] = [];
    const fakeFetch = jest.fn(async (url: string) => {
      urls.push(url);
      const params = new URL(url).searchParams;
      const page = Number(params.get("pageNo"));
      const group = params.get("topFinGrpNo");
      const code = `${group}-${page}`;
      return ok({
        err_cd: "000",
        max_page_no: group === "020000" ? 2 : 1,
        baseList: [base({ fin_prdt_cd: code })],
        optionList: [option({ fin_prdt_cd: code })],
      });
    });

    const products = await fetchFssProducts("savings", "test-key", fakeFetch);
    expect(products.map((p) => p.finPrdtCd)).toEqual(["020000-1", "020000-2", "030300-1"]);
    expect(urls).toHaveLength(3);
    expect(urls[0]).toContain("savingProductsSearch.json");
    expect(urls[0]).toContain("auth=test-key");
  });

  test("공시 API 오류 코드를 502로 알려 준다", async () => {
    const fakeFetch = async () => ok({ err_cd: "010", err_msg: "미등록 인증키" });
    await expect(fetchFssProducts("deposit", "bad-key", fakeFetch)).rejects.toMatchObject({
      statusCode: 502,
      message: expect.stringContaining("미등록 인증키"),
    });
  });

  test("인증키가 없으면 요청하지 않는다", async () => {
    const fakeFetch = jest.fn();
    await expect(fetchFssProducts("deposit", "", fakeFetch)).rejects.toThrow("FSS_API_KEY");
    expect(fakeFetch).not.toHaveBeenCalled();
  });
});
