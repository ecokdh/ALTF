import { getSupabase, throwDatabaseError } from "../config/supabase";
import Product from "../models/product.model";
import type {
  PreferentialConditionRow,
  ProductOptionRow,
  ProductRow,
  ProductType,
} from "../types/database.types";
import type { FssProductInput, ProductFilters } from "../types/product.types";
import HttpError from "../utils/httpError";
import { numberField, numericId, textField } from "../utils/input";

const PRODUCT_TYPES: ProductType[] = ["deposit", "savings"];

/** 쿼리스트링 → 검증된 필터. 잘못된 값은 400으로 알려 줍니다. */
export function parseFilters(query: Record<string, unknown>): ProductFilters {
  const filters: ProductFilters = {};
  if (query.type !== undefined) {
    if (!PRODUCT_TYPES.includes(query.type as ProductType))
      throw new HttpError(400, "'type'은 deposit 또는 savings여야 합니다.");
    filters.type = query.type as ProductType;
  }
  if (query.term !== undefined)
    filters.term = numberField(query.term, "term", { min: 1, max: 120, integer: true });
  if (query.bank !== undefined) {
    const bank = textField(query.bank, "bank", false, 100);
    if (bank) filters.bank = bank;
  }
  return filters;
}

/** 상품 id 목록에 해당하는 금리 옵션·우대조건을 한 번에 읽어 상품별로 묶습니다. */
async function loadChildren(ids: number[]) {
  const db = getSupabase();
  const [options, conditions] = await Promise.all([
    db.from("product_options").select("*").in("product_id", ids),
    db.from("preferential_conditions").select("*").in("product_id", ids),
  ]);
  if (options.error) throwDatabaseError(options.error);
  if (conditions.error) throwDatabaseError(conditions.error);
  const group = <T extends { product_id: number }>(rows: T[]) => {
    const map = new Map<number, T[]>();
    for (const row of rows) {
      const key = Number(row.product_id);
      map.set(key, [...(map.get(key) ?? []), row]);
    }
    return map;
  };
  return {
    options: group<ProductOptionRow>(options.data ?? []),
    conditions: group<PreferentialConditionRow>(conditions.data ?? []),
  };
}

/** 상품 행에 금리 옵션·우대조건을 붙여 모델로 만듭니다. */
async function withChildren(rows: ProductRow[]): Promise<Product[]> {
  if (rows.length === 0) return [];
  const children = await loadChildren(rows.map((row) => Number(row.id)));
  return rows.map((row) =>
    Product.fromDatabase(row, children.options.get(Number(row.id)), children.conditions.get(Number(row.id))),
  );
}

/**
 * 노출 중인 상품 목록. 세후 실수령액 정렬은 사용자 입력(금액·기간)에 따라 달라지므로
 * 클라이언트의 계산 모듈이 담당하고, 서버는 조건에 맞는 상품과 금리 정보만 제공합니다.
 */
export async function listProducts(query: Record<string, unknown>): Promise<Product[]> {
  const filters = parseFilters(query);
  let request = getSupabase().from("products").select("*").eq("is_published", true);
  if (filters.type) request = request.eq("product_type", filters.type);
  if (filters.bank) request = request.eq("bank_name", filters.bank);
  const { data, error } = await request.order("id", { ascending: true });
  if (error) throwDatabaseError(error);
  const products = await withChildren(data ?? []);
  const term = filters.term;
  return term ? products.filter((product) => product.hasTerm(term)) : products;
}

/** 관리자용 전체 목록: 숨긴 상품도 포함하고, 종류로만 거릅니다. */
export async function listAllProducts(query: Record<string, unknown>): Promise<Product[]> {
  const { type } = parseFilters({ type: query.type });
  let request = getSupabase().from("products").select("*");
  if (type) request = request.eq("product_type", type);
  const { data, error } = await request.order("id", { ascending: true });
  if (error) throwDatabaseError(error);
  return withChildren(data ?? []);
}

/** 노출 중인 상품의 은행 목록 (필터 선택지용) */
export async function listBanks(): Promise<string[]> {
  const { data, error } = await getSupabase().from("products").select("bank_name").eq("is_published", true);
  if (error) throwDatabaseError(error);
  return [...new Set((data ?? []).map((row) => row.bank_name))].sort((a, b) => a.localeCompare(b, "ko"));
}

export async function getProductById(id: string): Promise<Product> {
  const productId = numericId(id);
  const { data, error } = await getSupabase()
    .from("products")
    .select("*")
    .eq("id", productId)
    .eq("is_published", true)
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "상품을 찾을 수 없습니다.");
  const children = await loadChildren([productId]);
  return Product.fromDatabase(data, children.options.get(productId), children.conditions.get(productId));
}

/** 공시 상품 동기화: 하나의 SQL 트랜잭션으로 저장하고 처리한 상품 수를 돌려줍니다. */
export async function syncFssProducts(products: FssProductInput[]): Promise<number> {
  const { data, error } = await getSupabase().rpc("altf_sync_fss_products", {
    p_products: JSON.parse(JSON.stringify(products)),
  });
  if (error) throwDatabaseError(error);
  return Number(data ?? 0);
}

/**
 * 인기 상품: "내 상품에 담은 사람 수"가 많은 노출 상품. 집계는 SQL 함수가 하고(개인 정보 없이 숫자만),
 * 서버는 그 순서대로 상품 정보를 붙여 돌려줍니다. 추천이 아니라 이용 통계입니다.
 */
export async function listPopular(
  query: Record<string, unknown>,
): Promise<(Product & { holders: number })[]> {
  const limit =
    query.limit === undefined ? 5 : numberField(query.limit, "limit", { min: 1, max: 20, integer: true });
  const db = getSupabase();
  const ranked = await db.rpc("altf_popular_products", { p_limit: limit });
  if (ranked.error) throwDatabaseError(ranked.error);
  const ranking = (ranked.data ?? []).map((row) => ({
    id: Number(row.product_id),
    holders: Number(row.holders),
  }));
  if (ranking.length === 0) return [];
  const { data, error } = await db
    .from("products")
    .select("*")
    .in(
      "id",
      ranking.map((row) => row.id),
    )
    .eq("is_published", true);
  if (error) throwDatabaseError(error);
  const products = new Map((await withChildren(data ?? [])).map((product) => [product.id, product]));
  return ranking.flatMap(({ id, holders }) => {
    const product = products.get(id);
    return product ? [Object.assign(product, { holders })] : [];
  });
}
