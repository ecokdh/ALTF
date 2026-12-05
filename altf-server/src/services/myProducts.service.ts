import { getSupabase, throwDatabaseError } from "../config/supabase";
import MyProduct from "../models/myProduct.model";
import type { MyProductInsert, ProductType, TaxType } from "../types/database.types";
import HttpError from "../utils/httpError";
import { numberField, numericId, objectBody, textField } from "../utils/input";

const TAX_TYPES: TaxType[] = ["normal", "preferential", "taxFree"];
const PRODUCT_TYPES: ProductType[] = ["deposit", "savings"];

/** YYYY-MM-DD 형식이면서 실제로 있는 날짜인지 (2026-02-30 거부) */
export function dateField(value: unknown, field: string): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new HttpError(400, `'${field}'는 YYYY-MM-DD 형식이어야 합니다.`);
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value)
    throw new HttpError(400, `'${field}' 날짜가 올바르지 않습니다.`);
  const year = date.getUTCFullYear();
  if (year < 2000 || year > 2100) throw new HttpError(400, `'${field}' 날짜가 허용 범위를 벗어났습니다.`);
  return value;
}

type MyProductInput = Omit<MyProductInsert, "user_id">;

/**
 * 요청 본문 → 저장할 값. productId가 있으면 상품 이름·은행·종류를 DB에서 가져와
 * 클라이언트가 보낸 값보다 우선합니다. (다른 상품 이름으로 저장하는 것을 막음)
 */
export async function parseMyProductInput(body: unknown): Promise<MyProductInput> {
  const input = objectBody(body);
  const common = {
    amount: numberField(input.amount, "amount", { min: 1, max: 10_000_000_000, integer: true }),
    applied_rate: Math.round(numberField(input.appliedRate, "appliedRate", { min: 0, max: 100 }) * 100) / 100,
    months: numberField(input.months, "months", { min: 1, max: 120, integer: true }),
    interest_type: (input.interestType ?? "S") as "S" | "M",
    tax_type: (input.taxType ?? "normal") as TaxType,
    start_date: dateField(input.startDate, "startDate"),
    memo: textField(input.memo, "memo", false, 200),
  };
  if (common.interest_type !== "S" && common.interest_type !== "M")
    throw new HttpError(400, "'interestType'은 S 또는 M이어야 합니다.");
  if (!TAX_TYPES.includes(common.tax_type))
    throw new HttpError(400, "'taxType'은 normal, preferential, taxFree 중 하나여야 합니다.");

  if (input.productId !== undefined && input.productId !== null) {
    const productId = numericId(String(input.productId));
    const { data, error } = await getSupabase()
      .from("products")
      .select("id, product_type, bank_name, product_name")
      .eq("id", productId)
      .eq("is_published", true)
      .maybeSingle();
    if (error) throwDatabaseError(error);
    if (!data) throw new HttpError(404, "상품을 찾을 수 없습니다.");
    return {
      ...common,
      product_id: productId,
      product_type: data.product_type,
      bank_name: data.bank_name,
      product_name: data.product_name,
    };
  }

  // 목록에 없는 상품(다른 은행에서 가입한 상품 등)은 직접 입력합니다.
  const productType = input.productType as ProductType;
  if (!PRODUCT_TYPES.includes(productType))
    throw new HttpError(400, "'productType'은 deposit 또는 savings여야 합니다.");
  return {
    ...common,
    product_id: null,
    product_type: productType,
    bank_name: textField(input.bankName, "bankName", true, 100),
    product_name: textField(input.productName, "productName", true, 200),
  };
}

/** 내 상품 목록: 반드시 로그인 사용자의 id로 거릅니다. (요청 본문·쿼리의 사용자 id는 믿지 않음) */
export async function listMyProducts(userId: string): Promise<MyProduct[]> {
  const { data, error } = await getSupabase()
    .from("my_products")
    .select("*")
    .eq("user_id", userId)
    .order("start_date", { ascending: true });
  if (error) throwDatabaseError(error);
  return (data ?? [])
    .map(MyProduct.fromDatabase)
    .sort((a, b) => a.maturityDate.localeCompare(b.maturityDate) || a.id - b.id);
}

export async function createMyProduct(userId: string, body: unknown): Promise<MyProduct> {
  const values = await parseMyProductInput(body);
  const { data, error } = await getSupabase()
    .from("my_products")
    .insert({ ...values, user_id: userId })
    .select("*")
    .single();
  if (error) throwDatabaseError(error);
  return MyProduct.fromDatabase(data!);
}

export async function updateMyProduct(userId: string, id: string, body: unknown): Promise<MyProduct> {
  const myProductId = numericId(id);
  const values = await parseMyProductInput(body);
  // [권한] id와 user_id를 함께 조건으로 걸어, 다른 사람의 기록은 "없는 것"으로 처리합니다.
  const { data, error } = await getSupabase()
    .from("my_products")
    .update(values)
    .eq("id", myProductId)
    .eq("user_id", userId)
    .select("*")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "내 상품을 찾을 수 없습니다.");
  return MyProduct.fromDatabase(data);
}

export async function deleteMyProduct(userId: string, id: string): Promise<void> {
  const myProductId = numericId(id);
  const { data, error } = await getSupabase()
    .from("my_products")
    .delete()
    .eq("id", myProductId)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "내 상품을 찾을 수 없습니다.");
}
