import OpenAI from "openai";
import HttpError from "../utils/httpError";
import { numericId } from "../utils/input";
import { parseConditions, type ConditionInput } from "./admin.service";
import { getProductById } from "./products.service";

/**
 * 우대조건 AI 분석 (원페이저 03 P3)
 * 은행이 공시한 우대조건 원문(자유 서술)을 "체크할 수 있는 조건 + 가산 금리(%p)" 목록 초안으로 바꿉니다.
 * - [AI로 초안 만들기]: 상품 하나의 원문을 보내 초안만 돌려줍니다. 관리자가 고친 뒤 [저장]해야 보입니다.
 * - [우대조건 AI 정리]: 아직 정리되지 않은 상품만 한 번에 돌려 저장합니다. (conditionBatch.service)
 * - 원문과 AI 응답 원본은 저장하지 않습니다.
 */
export const DEFAULT_MODEL = "gpt-5.4-mini";

const INSTRUCTIONS = `너는 한국 은행 예·적금 상품의 "우대금리 조건" 원문을 정리하는 도우미다.
원문에서 고객이 충족 여부를 체크할 수 있는 우대 조건을 뽑아 JSON으로만 답한다.

규칙:
- 각 조건의 label은 25자 이내 한국어 명사구로 쓴다. 해당하면 다음 낱말을 그대로 넣는다: 급여이체, 연금, 카드, 첫거래/신규, 자동이체, 공과금, 비대면, 마케팅, 개인정보 동의, 청년, 소득, 잔액, 가입금액, 재예치, 만기, 자녀.
- rate는 그 조건을 채웠을 때 더해지는 연 금리(%p) 숫자다. 원문에 숫자가 있는 조건만 넣고, 숫자가 없거나 추측해야 하면 넣지 않는다.
- 한 조건에 여러 단계가 있으면(예: 실적 10만 원 0.1%p, 30만 원 0.2%p) 가장 높은 단계 하나로 쓰고 label에 기준을 적는다.
- 쿠폰·이벤트·추첨처럼 고객이 미리 알 수 없는 것은 넣지 않는다.
- 고객이 스스로 채울 수 없는 것은 조건이 아니므로 넣지 않고 skipped에 적는다:
  영업점장·지점장 재량 우대, 모든 가입자에게 주는 기본/공통 우대금리, 기간 한정 특판 금리, 은행이 정하는 VIP·등급 우대.
- 서로 함께 충족해야 하는 조건(예: 5천만 원 이상 가입하고 펀드 보유)은 하나의 조건으로 묶어 label에 모두 적는다.
- "아래 중 1가지 이상 충족 시"처럼 여러 항목 중 하나만 채우면 되는 경우, 항목마다 같은 금리를 따로 넣지 말고 하나의 조건으로 묶는다.
- 조건은 최대 10개.
- skipped에는 숫자가 없거나 애매해서 뺀 항목을 한 줄씩 짧게 적는다.
- maxTotal에는 원문이 밝힌 우대금리 합계 상한(%p)을 적고, 없으면 null.
원문에 없는 내용을 만들어 내지 않는다.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["conditions", "skipped", "maxTotal"],
  properties: {
    conditions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["label", "rate"],
        properties: { label: { type: "string" }, rate: { type: "number" } },
      },
    },
    skipped: { type: "array", items: { type: "string" } },
    maxTotal: { type: ["number", "null"] },
  },
} as const;

export interface ConditionSuggestion {
  conditions: ConditionInput[];
  skipped: string[];
  maxTotal: number | null;
  /** 가산 금리 합이 원문의 상한보다 크면 관리자에게 알립니다. */
  exceedsMax: boolean;
  model: string;
}

/** 테스트에서 가짜 응답을 넣을 수 있도록 필요한 부분만 정의합니다. */
export interface TextResponder {
  responses: {
    create(body: OpenAI.Responses.ResponseCreateParamsNonStreaming): Promise<{ output_text: string }>;
  };
}

let defaultClient: OpenAI | null = null;
export function clientFromEnv(): TextResponder {
  if (!process.env.OPENAI_API_KEY?.trim())
    throw new HttpError(503, "서버 .env에 OPENAI_API_KEY가 없어 AI 분석을 쓸 수 없습니다.");
  defaultClient ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY.trim(), timeout: 60_000, maxRetries: 1 });
  return defaultClient;
}

/**
 * 고객이 스스로 채울 수 없어 체크박스로 보여 주면 안 되는 항목 (AI가 지시를 어겨도 서버에서 한 번 더 거릅니다)
 * 영업점장·지점장 재량, 모두에게 주는 기본·공통 우대, 기간 한정 특판, 은행이 정하는 가입자격별 우대
 */
export const NOT_USER_CONDITION = /영업점장|지점장|재량|기본\s*우대|공통\s*우대|특판|가입자격별/;

/** AI 응답(JSON 문자열) → 검증된 제안. 형식이 틀리거나 범위를 벗어난 값은 거부합니다. (순수 함수) */
export function readSuggestion(outputText: string, model: string): ConditionSuggestion {
  let parsed: unknown;
  try {
    parsed = JSON.parse(outputText);
  } catch {
    throw new HttpError(502, "AI 응답을 읽을 수 없습니다. 다시 시도하세요.");
  }
  const body = parsed as { conditions?: unknown; skipped?: unknown; maxTotal?: unknown };
  // 0 이하·10 초과 같은 값은 기존 우대조건 검증(parseConditions)에서 그대로 거릅니다.
  const rawConditions = Array.isArray(body.conditions)
    ? body.conditions.filter(
        (c): c is { label: string; rate: number } =>
          typeof c === "object" &&
          c !== null &&
          typeof (c as { label?: unknown }).label === "string" &&
          typeof (c as { rate?: unknown }).rate === "number" &&
          (c as { rate: number }).rate > 0,
      )
    : [];
  let conditions: ConditionInput[];
  try {
    conditions = parseConditions(
      rawConditions.slice(0, 10).map((c) => ({ label: c.label.trim().slice(0, 200), rate: c.rate })),
    );
  } catch (error) {
    throw new HttpError(
      502,
      `AI 응답 형식이 올바르지 않습니다: ${error instanceof Error ? error.message : ""}`,
    );
  }
  const dropped = conditions.filter((c) => NOT_USER_CONDITION.test(c.label));
  conditions = conditions.filter((c) => !NOT_USER_CONDITION.test(c.label));
  const skipped = [
    ...dropped.map((c) => `${c.label} (고객이 채울 수 없는 우대)`),
    ...(Array.isArray(body.skipped) ? body.skipped.filter((s): s is string => typeof s === "string") : []),
  ].slice(0, 10);
  const maxTotal = typeof body.maxTotal === "number" && body.maxTotal > 0 ? body.maxTotal : null;
  const total = conditions.reduce((sum, c) => sum + c.rate, 0);
  return {
    conditions,
    skipped,
    maxTotal,
    exceedsMax: maxTotal !== null && total > maxTotal + 1e-9,
    model,
  };
}

/** 원문 → 우대조건 초안 */
export async function suggestConditions(
  specialCondition: string,
  client: TextResponder = clientFromEnv(),
  model = process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL,
): Promise<ConditionSuggestion> {
  const text = specialCondition.trim();
  if (!text) throw new HttpError(400, "이 상품은 우대조건 원문이 없어 분석할 수 없습니다.");
  let output: string;
  try {
    const response = await client.responses.create({
      model,
      instructions: INSTRUCTIONS,
      input: `우대조건 원문:\n${text.slice(0, 4000)}`,
      text: {
        format: { type: "json_schema", name: "preferential_conditions", schema: SCHEMA, strict: true },
      },
    });
    output = response.output_text;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (error instanceof OpenAI.APIError) {
      const status = error.status === 401 ? "인증키가 올바르지 않습니다" : `오류 ${error.status ?? ""}`;
      throw new HttpError(502, `AI 분석 실패 (OpenAI ${status})`);
    }
    throw new HttpError(502, "AI 분석 서버에 연결하지 못했습니다.");
  }
  return readSuggestion(output, model);
}

/** 관리자 화면의 [AI로 초안 만들기]: 상품의 우대조건 원문을 분석합니다. (숨긴 상품도 가능, 저장은 하지 않음) */
export async function suggestForProduct(id: string): Promise<ConditionSuggestion & { productId: number }> {
  const product = await getProductById(String(numericId(id)), { includeHidden: true });
  return { ...(await suggestConditions(product.specialCondition)), productId: product.id };
}
