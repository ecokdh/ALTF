jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
jest.mock("../src/services/products.service", () => ({ listAllProducts: jest.fn() }));
import { getSupabase } from "../src/config/supabase";
import type Product from "../src/models/product.model";
import {
  getBatchStatus,
  hasConditionText,
  listAdminProducts,
  needsAi,
  resetBatchState,
  runBatch,
  startBatch,
  textHash,
} from "../src/services/conditionBatch.service";
import type { TextResponder } from "../src/services/conditionParser.service";
import { listAllProducts } from "../src/services/products.service";
import HttpError from "../src/utils/httpError";
import { createFakeSupabase } from "./helpers/fakeSupabase";

let fake: ReturnType<typeof createFakeSupabase>;
const product = (id: number, specialCondition: string, conditions: unknown[] = []) =>
  ({ id, specialCondition, conditions }) as unknown as Product;

// 원문에 들어 있는 표시에 따라 AI 응답을 고릅니다.
function fakeAi(fail: (input: string) => Error | null = () => null) {
  const create = jest.fn(async ({ input }: { input: string }) => {
    const error = fail(input);
    if (error) throw error;
    const body = input.includes("[조건]")
      ? { conditions: [{ label: "급여이체", rate: 0.5 }], skipped: [], maxTotal: 0.5 }
      : input.includes("[넘침]")
        ? { conditions: [{ label: "카드", rate: 2 }], skipped: [], maxTotal: 1 }
        : { conditions: [], skipped: ["금리쿠폰"], maxTotal: null };
    return { output_text: JSON.stringify(body) };
  });
  return { client: { responses: { create } } as unknown as TextResponder, create };
}

const products = [
  product(1, "[조건] 급여이체 0.5%p"),
  product(2, "[없음] 금리쿠폰 지급"),
  product(3, "[넘침] 카드 2%p"),
  product(4, "[조건] 이미 정리됨", [{ id: 9, label: "급여", rate: 0.5 }]),
  product(5, "없음"),
  product(6, "[조건] 네트워크 오류"),
];

beforeEach(() => {
  jest.clearAllMocks();
  resetBatchState();
  fake = createFakeSupabase({ condition_ai_runs: [] });
  jest.mocked(getSupabase).mockReturnValue(fake as unknown as ReturnType<typeof getSupabase>);
  jest.mocked(listAllProducts).mockResolvedValue(products);
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("대상 고르기", () => {
  test("원문 유무와 요약값", () => {
    expect([" 없음 ", "해당 없음", "-", "", "1. 급여이체 0.3%p"].map(hasConditionText)).toEqual([
      false,
      false,
      false,
      false,
      true,
    ]);
    expect(textHash("급여이체  0.3%p\n")).toBe(textHash("급여이체 0.3%p"));
    expect(textHash("급여이체 0.3%p")).not.toBe(textHash("급여이체 0.4%p"));
  });

  test("우대조건이 있거나, 원문이 없거나, 같은 원문을 이미 돌린 상품은 빼고 원문이 바뀌면 다시 돌린다", () => {
    const runs = new Map([
      [1, { hash: textHash("[조건] 급여이체 0.5%p"), status: "empty" as const }],
      [6, { hash: textHash("예전 문구"), status: "empty" as const }],
    ]);
    expect(products.filter((p) => needsAi(p, runs)).map((p) => p.id)).toEqual([2, 3, 6]);
  });
});

describe("일괄 정리 (runBatch)", () => {
  test("조건이 있으면 저장, 없으면 기록만, 상한을 넘으면 검토 필요, 실패는 기록하지 않는다", async () => {
    const { client, create } = fakeAi((input) => (input.includes("네트워크") ? new Error("timeout") : null));
    const result = await runBatch({ client, concurrency: 2 });
    expect(result).toMatchObject({
      running: false,
      total: 4,
      done: 4,
      saved: 1,
      empty: 1,
      review: 1,
      failed: 1,
    });
    expect(create).toHaveBeenCalledTimes(4);
    // 저장은 조건이 있는 1번만
    expect(fake.rpc).toHaveBeenCalledTimes(1);
    expect(fake.rpc).toHaveBeenCalledWith("altf_replace_conditions", {
      p_product_id: 1,
      p_conditions: [{ label: "급여이체", rate: 0.5 }],
    });
    expect(fake.tables.condition_ai_runs!.map((r) => [r.product_id, r.status, r.condition_count])).toEqual(
      expect.arrayContaining([
        [1, "saved", 1],
        [2, "empty", 0],
        [3, "review", 0],
      ]),
    );
    expect(fake.tables.condition_ai_runs).toHaveLength(3);

    // 다시 누르면 실패했던 6번만 다시 돌린다
    const again = fakeAi();
    expect(await runBatch({ client: again.client })).toMatchObject({ total: 1, saved: 1, failed: 0 });
    expect(again.create).toHaveBeenCalledTimes(1);
    expect((await getBatchStatus()).pending).toBe(0);
  });

  test("키 오류처럼 계속 실패할 오류면 남은 상품을 돌리지 않고 멈춘다", async () => {
    const { client, create } = fakeAi(() => new HttpError(503, "서버 .env에 OPENAI_API_KEY가 없어"));
    const result = await runBatch({ client, concurrency: 1 });
    expect(create).toHaveBeenCalledTimes(1);
    expect(result.stoppedReason).toContain("OPENAI_API_KEY");
    expect(fake.tables.condition_ai_runs).toHaveLength(0);
  });

  test("관리자 버튼: 키가 없으면 503, 정리할 상품이 없으면 바로 끝", async () => {
    const saved = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    await expect(startBatch()).rejects.toMatchObject({ statusCode: 503 });
    process.env.OPENAI_API_KEY = "sk-test";
    jest.mocked(listAllProducts).mockResolvedValue([products[3]!, products[4]!]);
    expect(await startBatch()).toMatchObject({ running: false, pending: 0 });
    if (saved === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = saved;
  });

  test("관리자 목록에 AI 처리 결과와 원문 유무를 붙인다 (원문이 바뀌면 처리 안 한 것으로)", async () => {
    fake.tables.condition_ai_runs!.push(
      { product_id: 2, text_hash: textHash("[없음] 금리쿠폰 지급"), status: "empty" },
      { product_id: 3, text_hash: textHash("예전 문구"), status: "review" },
    );
    const list = await listAdminProducts({});
    expect(list.map((p) => [p.id, p.aiStatus, p.hasConditionText])).toEqual([
      [1, null, true],
      [2, "empty", true],
      [3, null, true],
      [4, null, true],
      [5, null, false],
      [6, null, true],
    ]);
  });
});
