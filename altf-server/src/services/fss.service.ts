import type { ProductType } from "../types/database.types";
import type { FssProductInput, ProductOption } from "../types/product.types";
import HttpError from "../utils/httpError";

/**
 * 금융감독원 금융상품통합비교공시 Open API
 * https://finlife.fss.or.kr  (인증키는 서버 .env의 FSS_API_KEY에만 보관)
 */
const FSS_BASE_URL = "https://finlife.fss.or.kr/finlifeapi";
const ENDPOINT: Record<ProductType, string> = {
  deposit: "depositProductsSearch.json",
  savings: "savingProductsSearch.json",
};
/** 020000: 은행, 030300: 저축은행 */
export const FSS_GROUPS = ["020000", "030300"] as const;

// ---- 공시 API 응답 형식 (필요한 필드만) ----
export interface FssBaseItem {
  dcls_month: string;
  fin_co_no: string;
  fin_prdt_cd: string;
  kor_co_nm: string;
  fin_prdt_nm: string;
  join_way?: string | null;
  mtrt_int?: string | null;
  spcl_cnd?: string | null;
  join_deny?: string | null;
  join_member?: string | null;
  etc_note?: string | null;
  max_limit?: number | null;
}
export interface FssOptionItem {
  fin_co_no: string;
  fin_prdt_cd: string;
  intr_rate_type: string;
  rsrv_type?: string | null;
  save_trm: string | number;
  intr_rate: number | null;
  intr_rate2: number | null;
}
export interface FssResult {
  err_cd: string;
  err_msg?: string;
  max_page_no?: number;
  now_page_no?: number;
  baseList?: FssBaseItem[];
  optionList?: FssOptionItem[];
}

const keyOf = (item: { fin_co_no: string; fin_prdt_cd: string }) => `${item.fin_co_no}::${item.fin_prdt_cd}`;
const text = (value: string | null | undefined): string => (value ?? "").trim();

function toOption(item: FssOptionItem, productType: ProductType): ProductOption | null {
  const saveTerm = Number(item.save_trm);
  const interestType = item.intr_rate_type === "M" ? "M" : item.intr_rate_type === "S" ? "S" : null;
  // 최고금리가 비어 있으면 기본금리로 대신하고, 둘 다 없으면 계산할 수 없으므로 제외합니다.
  const maxRate = item.intr_rate2 ?? item.intr_rate;
  if (!Number.isInteger(saveTerm) || saveTerm <= 0 || !interestType || maxRate === null) return null;
  const reserve =
    productType === "savings" && (item.rsrv_type === "S" || item.rsrv_type === "F") ? item.rsrv_type : "";
  return {
    saveTerm,
    interestType,
    reserveType: reserve,
    baseRate: item.intr_rate,
    maxRate,
  };
}

/**
 * 공시 API 응답(baseList + optionList) → 화면에 보여 줄 상품 형식으로 변환합니다. (순수 함수, DB에 저장하지 않음)
 * - 같은 상품이 여러 공시월로 오면 최신 공시월을 사용합니다.
 * - 금리 옵션이 하나도 없는 상품은 비교할 수 없으므로 제외합니다.
 */
export function normalizeFss(
  baseList: FssBaseItem[],
  optionList: FssOptionItem[],
  productType: ProductType,
): FssProductInput[] {
  const latest = new Map<string, FssBaseItem>();
  for (const base of baseList) {
    const prev = latest.get(keyOf(base));
    if (!prev || base.dcls_month > prev.dcls_month) latest.set(keyOf(base), base);
  }

  const optionsByKey = new Map<string, Map<string, ProductOption>>();
  for (const raw of optionList) {
    const option = toOption(raw, productType);
    if (!option) continue;
    const bucket = optionsByKey.get(keyOf(raw)) ?? new Map<string, ProductOption>();
    // 같은 기간·이자방식·적립방식이 중복되면 마지막 값을 사용합니다. (DB unique 제약과 일치)
    bucket.set(`${option.saveTerm}|${option.interestType}|${option.reserveType}`, option);
    optionsByKey.set(keyOf(raw), bucket);
  }

  const products: FssProductInput[] = [];
  for (const [key, base] of latest) {
    const options = [...(optionsByKey.get(key)?.values() ?? [])].sort((a, b) => a.saveTerm - b.saveTerm);
    if (options.length === 0) continue;
    const joinDeny = base.join_deny === "2" || base.join_deny === "3" ? base.join_deny : "1";
    products.push({
      productType,
      finCoNo: text(base.fin_co_no),
      finPrdtCd: text(base.fin_prdt_cd),
      bankName: text(base.kor_co_nm),
      productName: text(base.fin_prdt_nm),
      joinWay: text(base.join_way),
      joinMember: text(base.join_member),
      joinDeny,
      specialCondition: text(base.spcl_cnd),
      maturityInterest: text(base.mtrt_int),
      etcNote: text(base.etc_note),
      maxLimit: typeof base.max_limit === "number" && base.max_limit > 0 ? base.max_limit : null,
      disclosureMonth: text(base.dcls_month),
      options,
    });
  }
  return products;
}

type FetchLike = (url: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;
/** 금감원이 응답하지 않으면 10초 뒤 포기합니다. */
const fetchWithTimeout: FetchLike = (url) => fetch(url, { signal: AbortSignal.timeout(10_000) });

/** 공시 API 한 페이지 조회 */
export async function fetchFssPage(
  productType: ProductType,
  group: string,
  pageNo: number,
  apiKey: string,
  fetchImpl: FetchLike = fetchWithTimeout,
): Promise<FssResult> {
  const url = new URL(`${FSS_BASE_URL}/${ENDPOINT[productType]}`);
  url.searchParams.set("auth", apiKey);
  url.searchParams.set("topFinGrpNo", group);
  url.searchParams.set("pageNo", String(pageNo));
  const response = await fetchImpl(url.toString());
  if (!response.ok) throw new HttpError(502, `금감원 API 응답 오류 (HTTP ${response.status})`);
  const body = (await response.json()) as { result?: FssResult };
  const result = body.result;
  if (!result) throw new HttpError(502, "금감원 API 응답 형식이 올바르지 않습니다.");
  if (result.err_cd !== "000") {
    throw new HttpError(502, `금감원 API 오류 (${result.err_cd}): ${result.err_msg ?? ""}`.trim());
  }
  return result;
}

/** 은행·저축은행의 모든 페이지를 모아 정규화합니다. */
export async function fetchFssProducts(
  productType: ProductType,
  apiKey: string,
  fetchImpl: FetchLike = fetchWithTimeout,
): Promise<FssProductInput[]> {
  if (!apiKey) throw new Error("서버 .env에 FSS_API_KEY를 설정하세요.");
  const baseList: FssBaseItem[] = [];
  const optionList: FssOptionItem[] = [];
  for (const group of FSS_GROUPS) {
    let page = 1;
    let maxPage = 1;
    do {
      const result = await fetchFssPage(productType, group, page, apiKey, fetchImpl);
      baseList.push(...(result.baseList ?? []));
      optionList.push(...(result.optionList ?? []));
      maxPage = result.max_page_no ?? 1;
      page += 1;
    } while (page <= maxPage);
  }
  return normalizeFss(baseList, optionList, productType);
}
