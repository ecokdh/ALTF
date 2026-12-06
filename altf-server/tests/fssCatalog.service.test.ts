jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
jest.mock("../src/services/fss.service");
import { getSupabase } from "../src/config/supabase";
import { fetchFssProducts } from "../src/services/fss.service";
import {
  CACHE_TTL_MS,
  RETRY_AFTER_MS,
  getFssCatalog,
  resetFssCatalog,
} from "../src/services/fssCatalog.service";
import type { FssProductInput } from "../src/types/product.types";
import { createFakeSupabase, sampleTables } from "./helpers/fakeSupabase";

const item = (productType: "deposit" | "savings"): FssProductInput => ({
  productType,
  finCoNo: "0010001",
  finPrdtCd: `${productType}-1`,
  bankName: "실제은행",
  productName: "실제 상품",
  joinWay: "",
  joinMember: "",
  joinDeny: "1",
  specialCondition: "",
  maturityInterest: "",
  etcNote: "",
  maxLimit: null,
  disclosureMonth: "202611",
  options: [],
});

let fake: ReturnType<typeof createFakeSupabase>;
const previousKey = process.env.FSS_API_KEY;
const T0 = 1_800_000_000_000;

beforeEach(() => {
  jest.clearAllMocks();
  resetFssCatalog();
  process.env.FSS_API_KEY = "test-key";
  fake = createFakeSupabase(sampleTables());
  jest.mocked(getSupabase).mockReturnValue(fake as unknown as ReturnType<typeof getSupabase>);
  jest.mocked(fetchFssProducts).mockImplementation(async (type) => [item(type)]);
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});
afterAll(() => {
  if (previousKey === undefined) delete process.env.FSS_API_KEY;
  else process.env.FSS_API_KEY = previousKey;
  resetFssCatalog();
});

test("인증키가 없으면 금감원을 부르지 않는다", async () => {
  delete process.env.FSS_API_KEY;
  expect(await getFssCatalog()).toEqual({ status: "disabled", products: [], fetchedAt: null, error: null });
  expect(fetchFssProducts).not.toHaveBeenCalled();
});

test("받은 정보는 1시간 동안 다시 쓰고, 지나면 다시 받는다", async () => {
  const first = await getFssCatalog({ now: T0 });
  expect(first.status).toBe("live");
  expect(first.products).toHaveLength(2);
  expect(fetchFssProducts).toHaveBeenCalledTimes(2); // 예금·적금

  await getFssCatalog({ now: T0 + CACHE_TTL_MS - 1 });
  expect(fetchFssProducts).toHaveBeenCalledTimes(2);

  await getFssCatalog({ now: T0 + CACHE_TTL_MS });
  expect(fetchFssProducts).toHaveBeenCalledTimes(4);
});

test("DB에는 상품 코드만 등록한다 (공시 내용은 저장하지 않음)", async () => {
  await getFssCatalog({ now: T0 });
  expect(fake.rpc).toHaveBeenCalledTimes(1);
  const [, args] = fake.rpc.mock.calls[0]!;
  expect(args).toEqual({
    p_codes: [
      { productType: "deposit", finCoNo: "0010001", finPrdtCd: "deposit-1" },
      { productType: "savings", finCoNo: "0010001", finPrdtCd: "savings-1" },
    ],
  });
});

test("동시에 여러 요청이 와도 금감원은 한 번만 부른다", async () => {
  await Promise.all([getFssCatalog({ now: T0 }), getFssCatalog({ now: T0 }), getFssCatalog({ now: T0 })]);
  expect(fetchFssProducts).toHaveBeenCalledTimes(2);
});

test("실패하면 직전 정보를 stale로 보여 주고, 5분 동안은 다시 부르지 않는다", async () => {
  await getFssCatalog({ now: T0 });
  jest.mocked(fetchFssProducts).mockRejectedValue(new Error("금감원 API 응답 오류 (HTTP 500)"));

  const stale = await getFssCatalog({ now: T0 + CACHE_TTL_MS });
  expect(stale.status).toBe("stale");
  expect(stale.products).toHaveLength(2);
  expect(stale.error).toContain("HTTP 500");
  const calls = jest.mocked(fetchFssProducts).mock.calls.length;

  await getFssCatalog({ now: T0 + CACHE_TTL_MS + RETRY_AFTER_MS - 1 });
  expect(fetchFssProducts).toHaveBeenCalledTimes(calls);
  await getFssCatalog({ now: T0 + CACHE_TTL_MS + RETRY_AFTER_MS });
  expect(jest.mocked(fetchFssProducts).mock.calls.length).toBeGreaterThan(calls);
});

test("받은 적이 없는데 실패하면 unavailable, 관리자 강제 새로고침은 오류를 던진다", async () => {
  jest.mocked(fetchFssProducts).mockRejectedValue(new Error("timeout"));
  expect(await getFssCatalog({ now: T0 })).toMatchObject({ status: "unavailable", products: [] });
  await expect(getFssCatalog({ force: true, now: T0 + 1 })).rejects.toThrow("timeout");
});
