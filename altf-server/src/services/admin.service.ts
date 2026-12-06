import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { Json, ProductType } from "../types/database.types";
import type { ProductOption } from "../types/product.types";
import HttpError from "../utils/httpError";
import { numberField, numericId, objectBody, textField } from "../utils/input";
import { getFssCatalog } from "./fssCatalog.service";

const PRODUCT_TYPES: ProductType[] = ["deposit", "savings"];
// 검증을 마친 일반 객체를 RPC의 jsonb 인자로 넘깁니다.
const toJson = (value: unknown): Json => JSON.parse(JSON.stringify(value)) as Json;

export interface ConditionInput {
  label: string;
  rate: number;
}

/** 우대조건 목록 검증: 최대 10개, 이름 1~200자, 가산 금리 0 초과 10%p 이하 */
export function parseConditions(value: unknown): ConditionInput[] {
  if (!Array.isArray(value) || value.length > 10)
    throw new HttpError(400, "'conditions'는 10개 이하의 배열이어야 합니다.");
  return value.map((item, index) => {
    const condition = objectBody(item);
    const rate = numberField(condition.rate, `conditions[${index}].rate`, { min: 0.01, max: 10 });
    return {
      label: textField(condition.label, `conditions[${index}].label`, true, 200),
      rate: Math.round(rate * 100) / 100,
    };
  });
}

/** 금리 옵션 검증: 1~20개, 같은 기간·방식·적립식은 한 번만, 최고금리 ≥ 기본금리 */
export function parseOptions(value: unknown, productType: ProductType): ProductOption[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 20)
    throw new HttpError(400, "금리 옵션을 1개 이상 20개 이하로 입력하세요.");
  const seen = new Set<string>();
  return value.map((item, index) => {
    const option = objectBody(item);
    const field = (name: string) => `options[${index}].${name}`;
    const saveTerm = numberField(option.saveTerm, field("saveTerm"), { min: 1, max: 120, integer: true });
    const interestType = option.interestType;
    if (interestType !== "S" && interestType !== "M")
      throw new HttpError(400, `'${field("interestType")}'은 S 또는 M이어야 합니다.`);
    // 예금은 적립방식이 없고, 적금은 정액(S)·자유(F) 중 하나입니다.
    const reserveType = productType === "deposit" ? "" : option.reserveType;
    if (reserveType !== "" && reserveType !== "S" && reserveType !== "F")
      throw new HttpError(400, `'${field("reserveType")}'은 S 또는 F여야 합니다.`);
    if (productType === "savings" && reserveType === "")
      throw new HttpError(400, `'${field("reserveType")}': 적금은 적립방식(S·F)이 필요합니다.`);
    const baseRate =
      option.baseRate === null || option.baseRate === undefined || option.baseRate === ""
        ? null
        : numberField(option.baseRate, field("baseRate"), { min: 0, max: 100 });
    const maxRate = numberField(option.maxRate, field("maxRate"), { min: 0, max: 100 });
    if (baseRate !== null && maxRate < baseRate)
      throw new HttpError(400, `'${field("maxRate")}'는 기본금리보다 작을 수 없습니다.`);
    const key = `${saveTerm}-${interestType}-${reserveType}`;
    if (seen.has(key)) throw new HttpError(400, `${saveTerm}개월 ${interestType} 옵션이 중복되었습니다.`);
    seen.add(key);
    return { saveTerm, interestType, reserveType, baseRate, maxRate };
  });
}

/** 직접 등록(정책) 상품 입력 검증 → SQL 함수 altf_save_manual_product의 p_product */
export function parseManualProduct(body: unknown) {
  const input = objectBody(body);
  const productType = input.productType as ProductType;
  if (!PRODUCT_TYPES.includes(productType))
    throw new HttpError(400, "'productType'은 deposit 또는 savings여야 합니다.");
  const joinDeny = input.joinDeny ?? "1";
  if (joinDeny !== "1" && joinDeny !== "2" && joinDeny !== "3")
    throw new HttpError(400, "'joinDeny'는 1, 2, 3 중 하나여야 합니다.");
  const maxLimit =
    input.maxLimit === null || input.maxLimit === undefined || input.maxLimit === ""
      ? null
      : numberField(input.maxLimit, "maxLimit", { min: 1, max: 10_000_000_000, integer: true });
  return {
    productType,
    bankName: textField(input.bankName, "bankName", true, 100),
    productName: textField(input.productName, "productName", true, 200),
    joinWay: textField(input.joinWay, "joinWay", false, 200),
    joinMember: textField(input.joinMember, "joinMember", false, 500),
    joinDeny,
    specialCondition: textField(input.specialCondition, "specialCondition", false, 2000),
    maturityInterest: textField(input.maturityInterest, "maturityInterest", false, 1000),
    etcNote: textField(input.etcNote, "etcNote", false, 1000),
    maxLimit,
    options: parseOptions(input.options, productType),
    conditions: parseConditions(input.conditions ?? []),
  };
}

/** 직접 등록 상품 생성(id 없음)·수정 → 저장된 상품 id */
export async function saveManualProduct(id: string | null, body: unknown): Promise<number> {
  const productId = id === null ? null : numericId(id);
  const product = parseManualProduct(body);
  const { data, error } = await getSupabase().rpc("altf_save_manual_product", {
    p_id: productId,
    p_product: toJson(product),
  });
  if (error) throwDatabaseError(error);
  return Number(data);
}

/** 우대조건 태깅 (공시 상품 포함) */
export async function replaceConditions(id: string, body: unknown): Promise<number> {
  const productId = numericId(id);
  const conditions = parseConditions(objectBody(body).conditions);
  const { data, error } = await getSupabase().rpc("altf_replace_conditions", {
    p_product_id: productId,
    p_conditions: toJson(conditions),
  });
  if (error) throwDatabaseError(error);
  return Number(data);
}

/** 노출 여부 변경 (검수 전 상품 숨김 등) */
export async function setPublished(id: string, body: unknown): Promise<{ id: number; isPublished: boolean }> {
  const productId = numericId(id);
  const { isPublished } = objectBody(body);
  if (typeof isPublished !== "boolean")
    throw new HttpError(400, "'isPublished'는 true 또는 false여야 합니다.");
  const { data, error } = await getSupabase()
    .from("products")
    .update({ is_published: isPublished })
    .eq("id", productId)
    .select("id, is_published")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "상품을 찾을 수 없습니다.");
  return { id: Number(data.id), isPublished: data.is_published };
}

/** 직접 등록 상품만 삭제할 수 있습니다. 공시 상품은 금감원에서 계속 오므로 숨김을 사용합니다. */
export async function deleteManualProduct(id: string): Promise<void> {
  const productId = numericId(id);
  const { data, error } = await getSupabase()
    .from("products")
    .delete()
    .eq("id", productId)
    .eq("source", "manual")
    .select("id")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "삭제할 직접 등록 상품이 없습니다. 공시 상품은 숨김으로 처리하세요.");
}

/**
 * 관리자 화면의 "금감원 다시 불러오기" 버튼: 1시간을 기다리지 않고 지금 금감원에서 다시 받습니다.
 * 공시 내용은 DB에 저장하지 않으며(약관 제9조 ③), 새 상품 코드만 등록됩니다.
 */
export async function refreshFss(): Promise<{ deposit: number; savings: number; fetchedAt: string | null }> {
  if (!process.env.FSS_API_KEY?.trim())
    throw new HttpError(503, "서버 .env에 FSS_API_KEY가 없어 금감원 정보를 불러올 수 없습니다.");
  let catalog;
  try {
    catalog = await getFssCatalog({ force: true });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(
      502,
      `금감원 정보를 불러오지 못했습니다: ${error instanceof Error ? error.message : ""}`,
    );
  }
  const count = (type: ProductType) => catalog.products.filter((item) => item.productType === type).length;
  return { deposit: count("deposit"), savings: count("savings"), fetchedAt: catalog.fetchedAt };
}
