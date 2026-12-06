import { createHash } from "node:crypto";
import { getSupabase, throwDatabaseError } from "../config/supabase";
import type Product from "../models/product.model";
import type { ConditionAiStatus, Json } from "../types/database.types";
import HttpError from "../utils/httpError";
import { clientFromEnv, suggestConditions, type TextResponder } from "./conditionParser.service";
import { listAllProducts } from "./products.service";

/**
 * 우대조건 AI 일괄 정리 (관리자 화면의 [우대조건 AI 정리] 버튼, npm run ai:fill)
 * - 대상: 우대조건 원문이 있고, 아직 우대조건이 없고, 같은 원문으로 AI를 돌린 적이 없는 상품
 *   → 이미 정리된 상품(관리자가 직접 했든 AI가 했든)과 같은 문구는 다시 돌리지 않습니다.
 *   → 은행이 문구를 바꾸면(요약값이 달라지면) 우대조건이 비어 있는 경우에만 다시 돌립니다.
 * - 결과: 조건이 있으면 바로 저장(saved), 나눌 조건이 없으면 기록만(empty),
 *   합계가 공시 최고금리를 넘으면 저장하지 않고 "검토 필요"(review)로 남겨 관리자가 확인합니다.
 * - 실패(네트워크 등)는 기록하지 않아 다음 실행 때 다시 시도합니다.
 */

export type AiStatus = ConditionAiStatus | null;
export type AdminProduct = Product & { aiStatus: AiStatus; hasConditionText: boolean };

export interface BatchState {
  running: boolean;
  total: number;
  done: number;
  saved: number;
  empty: number;
  review: number;
  failed: number;
  startedAt: string | null;
  finishedAt: string | null;
  stoppedReason: string | null;
}

const idle = (): BatchState => ({
  running: false,
  total: 0,
  done: 0,
  saved: 0,
  empty: 0,
  review: 0,
  failed: 0,
  startedAt: null,
  finishedAt: null,
  stoppedReason: null,
});
let state: BatchState = idle();

/** 원문 비교용 요약값 (원문을 되살릴 수 없음). 띄어쓰기 차이는 같은 문구로 봅니다. */
export function textHash(text: string): string {
  return createHash("sha256").update(text.replace(/\s+/g, " ").trim()).digest("hex").slice(0, 16);
}

/** 분석할 우대조건 문장이 있는지 ("없음", "-" 같은 표시는 없음으로 봅니다) */
export function hasConditionText(text: string): boolean {
  const value = text.replace(/\s+/g, " ").trim();
  return value.length > 0 && !/^(없음|해당\s?없음|해당사항\s?없음|-|\.|n\/a)$/i.test(value);
}

type RunInfo = { hash: string; status: ConditionAiStatus };

async function loadRuns(): Promise<Map<number, RunInfo>> {
  const { data, error } = await getSupabase()
    .from("condition_ai_runs")
    .select("product_id, text_hash, status");
  if (error) throwDatabaseError(error);
  return new Map(
    (data ?? []).map((row) => [Number(row.product_id), { hash: row.text_hash, status: row.status }]),
  );
}

/** 지금 원문 기준의 AI 처리 결과 (원문이 바뀌었으면 처리 안 한 것으로 봄) */
export function aiStatusOf(product: Product, runs: Map<number, RunInfo>): AiStatus {
  const run = runs.get(product.id);
  return run && run.hash === textHash(product.specialCondition) ? run.status : null;
}

/** AI를 돌릴 상품인지 */
export function needsAi(product: Product, runs: Map<number, RunInfo>): boolean {
  return (
    hasConditionText(product.specialCondition) &&
    product.conditions.length === 0 &&
    aiStatusOf(product, runs) === null
  );
}

async function loadTargets(): Promise<Product[]> {
  const [products, runs] = await Promise.all([listAllProducts({}), loadRuns()]);
  return products.filter((product) => needsAi(product, runs));
}

/** 관리자 상품 목록: AI 처리 결과와 원문 유무를 붙여 "정리 필요" 여부를 화면에서 고를 수 있게 합니다. */
export async function listAdminProducts(query: Record<string, unknown>): Promise<AdminProduct[]> {
  const [products, runs] = await Promise.all([listAllProducts(query), loadRuns()]);
  return products.map((product) =>
    Object.assign(product, {
      aiStatus: aiStatusOf(product, runs),
      hasConditionText: hasConditionText(product.specialCondition),
    }),
  );
}

/** 진행 상황 + 아직 돌리지 않은 상품 수 */
export async function getBatchStatus(): Promise<BatchState & { pending: number }> {
  const pending = state.running ? Math.max(state.total - state.done, 0) : (await loadTargets()).length;
  return { ...state, pending };
}

async function processOne(product: Product, client: TextResponder, model: string | undefined): Promise<void> {
  const suggestion = await suggestConditions(product.specialCondition, client, model);
  const status: ConditionAiStatus = suggestion.exceedsMax
    ? "review"
    : suggestion.conditions.length === 0
      ? "empty"
      : "saved";
  const db = getSupabase();
  if (status === "saved") {
    const { error } = await db.rpc("altf_replace_conditions", {
      p_product_id: product.id,
      p_conditions: JSON.parse(JSON.stringify(suggestion.conditions)) as Json,
    });
    if (error) throwDatabaseError(error);
  }
  const { error } = await db.from("condition_ai_runs").upsert(
    {
      product_id: product.id,
      text_hash: textHash(product.specialCondition),
      status,
      condition_count: status === "saved" ? suggestion.conditions.length : 0,
      model: suggestion.model,
      ran_at: new Date().toISOString(),
    },
    { onConflict: "product_id" },
  );
  if (error) throwDatabaseError(error);
  state[status] += 1;
}

/** 키가 틀렸거나 없으면 남은 상품도 모두 실패하므로 멈춥니다. */
function isFatal(error: unknown): boolean {
  return (
    error instanceof HttpError &&
    (error.statusCode === 503 || (error.statusCode === 502 && error.message.includes("인증키")))
  );
}

/** 일괄 정리 실행 (끝날 때까지 기다림). 이미 실행 중이면 409 */
export async function runBatch(
  options: { client?: TextResponder; model?: string; concurrency?: number; limit?: number } = {},
): Promise<BatchState> {
  if (state.running) throw new HttpError(409, "우대조건 AI 정리가 이미 진행 중입니다.");
  const client = options.client ?? clientFromEnv();
  state = { ...idle(), running: true, startedAt: new Date().toISOString() };
  try {
    const targets = (await loadTargets()).slice(0, options.limit ?? Infinity);
    state.total = targets.length;
    let next = 0;
    const worker = async () => {
      while (next < targets.length && !state.stoppedReason) {
        const product = targets[next++]!;
        try {
          await processOne(product, client, options.model);
        } catch (error) {
          state.failed += 1;
          console.error(
            `[우대조건 AI 정리] #${product.id} 실패:`,
            error instanceof Error ? error.message : error,
          );
          if (isFatal(error)) state.stoppedReason = error instanceof Error ? error.message : "AI 설정 오류";
        } finally {
          state.done += 1;
        }
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, options.concurrency ?? 4) }, worker));
  } catch (error) {
    state.stoppedReason = error instanceof Error ? error.message : "알 수 없는 오류";
  } finally {
    state.running = false;
    state.finishedAt = new Date().toISOString();
  }
  return { ...state };
}

/** 관리자 버튼: 백그라운드로 시작하고 바로 진행 상황을 돌려줍니다. (수백 개라 몇 분 걸림) */
export async function startBatch(): Promise<BatchState & { pending: number }> {
  if (state.running) throw new HttpError(409, "우대조건 AI 정리가 이미 진행 중입니다.");
  clientFromEnv(); // 키가 없으면 여기서 503
  const pending = (await loadTargets()).length;
  if (pending === 0) return { ...state, pending: 0 };
  void runBatch();
  // runBatch가 state를 바로 running으로 바꾸므로 지금 상태를 그대로 돌려줍니다.
  return { ...state, pending };
}

/** 테스트용 */
export function resetBatchState(): void {
  state = idle();
}
