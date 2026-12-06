import { getSupabase, throwDatabaseError } from "../config/supabase";
import Product from "../models/product.model";
import type {
  PreferentialConditionRow,
  ProductOptionRow,
  ProductRow,
  ProductType,
} from "../types/database.types";
import type { FssRegistryEntry, ProductFilters } from "../types/product.types";
import HttpError from "../utils/httpError";
import { numberField, numericId, textField } from "../utils/input";
import { FSS_ATTRIBUTION, getFssCatalog } from "./fssCatalog.service";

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

const codeKey = (item: { productType: ProductType; finCoNo: string; finPrdtCd: string }) =>
  `${item.productType}|${item.finCoNo}|${item.finPrdtCd}`;

/** 공시 상품의 우리 쪽 정보(번호·노출 여부·정리한 우대조건)를 코드별로 읽습니다. */
async function loadRegistry(): Promise<Map<string, FssRegistryEntry>> {
  const { data, error } = await getSupabase().rpc("altf_fss_registry");
  if (error) throwDatabaseError(error);
  const entries = Array.isArray(data) ? (data as unknown as FssRegistryEntry[]) : [];
  return new Map(entries.map((entry) => [codeKey(entry), { ...entry, id: Number(entry.id) }]));
}

/** 금감원 실시간 공시 상품 + 우리 쪽 정보 */
async function loadFssProducts(includeHidden: boolean, type?: ProductType): Promise<Product[]> {
  const catalog = await getFssCatalog();
  const items = catalog.products.filter((item) => !type || item.productType === type);
  if (items.length === 0) return [];
  const registry = await loadRegistry();
  return items.flatMap((item) => {
    const entry = registry.get(codeKey(item));
    if (!entry || (!includeHidden && !entry.isPublished)) return [];
    return [Product.fromFss(item, entry, catalog.fetchedAt)];
  });
}

/** 관리자가 직접 등록한 상품 (정책 상품·제보 상품) — DB에 저장된 우리 데이터 */
async function loadManualProducts(includeHidden: boolean, type?: ProductType): Promise<Product[]> {
  let request = getSupabase().from("products").select("*").eq("source", "manual");
  if (!includeHidden) request = request.eq("is_published", true);
  if (type) request = request.eq("product_type", type);
  const { data, error } = await request.order("id", { ascending: true });
  if (error) throwDatabaseError(error);
  return withChildren(data ?? []);
}

async function loadAll(includeHidden: boolean, type?: ProductType): Promise<Product[]> {
  const [manual, fss] = await Promise.all([
    loadManualProducts(includeHidden, type),
    loadFssProducts(includeHidden, type),
  ]);
  return [...manual, ...fss].sort((a, b) => a.id - b.id);
}

/**
 * 노출 중인 상품 목록. 세후 실수령액 정렬은 사용자 입력(금액·기간)에 따라 달라지므로
 * 클라이언트의 계산 모듈이 담당하고, 서버는 조건에 맞는 상품과 금리 정보만 제공합니다.
 */
export async function listProducts(query: Record<string, unknown>): Promise<Product[]> {
  const filters = parseFilters(query);
  const products = await loadAll(false, filters.type);
  return products.filter(
    (product) =>
      (!filters.bank || product.bankName === filters.bank) &&
      (!filters.term || product.hasTerm(filters.term)),
  );
}

/** 관리자용 전체 목록: 숨긴 상품도 포함하고, 종류로만 거릅니다. */
export async function listAllProducts(query: Record<string, unknown>): Promise<Product[]> {
  const { type } = parseFilters({ type: query.type });
  return loadAll(true, type);
}

/** 노출 중인 상품의 은행 목록 (필터 선택지용) */
export async function listBanks(): Promise<string[]> {
  const products = await loadAll(false);
  return [...new Set(products.map((product) => product.bankName))].sort((a, b) => a.localeCompare(b, "ko"));
}

/**
 * 상품 상세 (노출 중인 상품만).
 * 공시 상품은 금감원에서 받은 최신 정보로 보여 주고, 지금 공시되지 않는 상품이면 404입니다.
 */
export async function getProductById(
  id: string,
  options: { includeHidden?: boolean } = {},
): Promise<Product> {
  const productId = numericId(id);
  let request = getSupabase().from("products").select("*").eq("id", productId);
  if (!options.includeHidden) request = request.eq("is_published", true);
  const { data, error } = await request.maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(404, "상품을 찾을 수 없습니다.");
  const children = await loadChildren([productId]);
  if (data.source === "manual") {
    return Product.fromDatabase(data, children.options.get(productId), children.conditions.get(productId));
  }
  const catalog = await getFssCatalog();
  const item = catalog.products.find(
    (candidate) =>
      candidate.productType === data.product_type &&
      candidate.finCoNo === data.fin_co_no &&
      candidate.finPrdtCd === data.fin_prdt_cd,
  );
  if (!item) {
    throw new HttpError(
      catalog.status === "live" || catalog.status === "stale" ? 404 : 503,
      catalog.status === "live" || catalog.status === "stale"
        ? "지금은 금감원에 공시되지 않는 상품입니다."
        : "금감원 공시 정보를 불러오지 못했습니다. 잠시 뒤 다시 시도하세요.",
    );
  }
  const conditions = (children.conditions.get(productId) ?? [])
    .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
    .map((row) => ({ id: Number(row.id), label: row.label, rate: Number(row.rate) }));
  return Product.fromFss(
    item,
    {
      id: productId,
      productType: data.product_type,
      finCoNo: data.fin_co_no,
      finPrdtCd: data.fin_prdt_cd,
      isPublished: data.is_published,
      conditions,
    },
    catalog.fetchedAt,
  );
}

/** 공시 정보 상태와 출처 표시 (화면 하단 "금감원 공시 기준 …" 안내용) */
export async function getSourceStatus() {
  const catalog = await getFssCatalog();
  const months = catalog.products.map((item) => item.disclosureMonth).filter(Boolean);
  return {
    status: catalog.status,
    fetchedAt: catalog.fetchedAt,
    disclosureMonth: months.length ? months.reduce((a, b) => (a > b ? a : b)) : null,
    productCount: catalog.products.length,
    attribution: FSS_ATTRIBUTION,
  };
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
  const ranked = await getSupabase().rpc("altf_popular_products", { p_limit: limit });
  if (ranked.error) throwDatabaseError(ranked.error);
  const ranking = (ranked.data ?? []).map((row) => ({
    id: Number(row.product_id),
    holders: Number(row.holders),
  }));
  if (ranking.length === 0) return [];
  const products = new Map((await loadAll(false)).map((product) => [product.id, product]));
  return ranking.flatMap(({ id, holders }) => {
    const product = products.get(id);
    return product ? [Object.assign(product, { holders })] : [];
  });
}
