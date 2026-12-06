import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { FssProductInput } from "../types/product.types";
import { fetchFssProducts } from "./fss.service";

/**
 * 금감원 공시 상품 "실시간 조회" 담당.
 *
 * 금감원 오픈 API 이용약관 제9조 ③은 받은 정보를 복제·저장하지 말고 실시간으로 연동만 하도록 정합니다.
 * 그래서 공시 내용은 DB에 넣지 않고, 서버 메모리에 짧게(1시간)만 들고 있다가 다시 받습니다.
 * (사용자 요청마다 금감원을 9번씩 부르지 않기 위한 응답 재사용이며, 서버를 끄면 사라집니다)
 * DB에는 상품마다 우리 쪽 번호를 붙이기 위한 코드만 등록합니다. → altf_register_fss_codes
 */
export const FSS_ATTRIBUTION = "금융상품통합비교공시시스템(금융감독원) 금융회사 상품정보";
export const CACHE_TTL_MS = 60 * 60 * 1000;
/** 금감원 조회가 실패하면 잠시 다시 부르지 않습니다. (사용자 요청마다 느려지는 것을 막음) */
export const RETRY_AFTER_MS = 5 * 60 * 1000;

/** live: 1시간 안에 받은 정보 / stale: 다시 받기에 실패해 직전 정보를 보여 주는 중 / unavailable: 받은 적이 없고 실패 / disabled: 인증키 없음 */
export type FssStatus = "live" | "stale" | "unavailable" | "disabled";

export interface FssCatalog {
  status: FssStatus;
  products: FssProductInput[];
  fetchedAt: string | null;
  error: string | null;
}

let cache: { products: FssProductInput[]; fetchedAt: number } | null = null;
let failure: { at: number; message: string } | null = null;
let inflight: Promise<FssProductInput[]> | null = null;

const apiKey = () => process.env.FSS_API_KEY?.trim() ?? "";
const messageOf = (error: unknown) => (error instanceof Error ? error.message : "금감원 조회 실패");

async function load(key: string): Promise<FssProductInput[]> {
  const [deposit, savings] = await Promise.all([
    fetchFssProducts("deposit", key),
    fetchFssProducts("savings", key),
  ]);
  const products = [...deposit, ...savings];
  // 새로 공시된 상품에 우리 쪽 번호를 붙입니다. (코드만 저장, 이미 있는 코드는 그대로)
  const { error } = await getSupabase().rpc("altf_register_fss_codes", {
    p_codes: products.map(({ productType, finCoNo, finPrdtCd }) => ({ productType, finCoNo, finPrdtCd })),
  });
  if (error) throwDatabaseError(error);
  return products;
}

function snapshot(status: FssStatus): FssCatalog {
  return {
    status,
    products: cache?.products ?? [],
    fetchedAt: cache ? new Date(cache.fetchedAt).toISOString() : null,
    error: status === "live" ? null : (failure?.message ?? null),
  };
}

/**
 * 공시 상품 목록. 1시간이 지났으면 금감원에서 다시 받습니다.
 * force: 관리자의 "지금 다시 불러오기" — 실패하면 오류를 그대로 던집니다.
 */
export async function getFssCatalog(options: { force?: boolean; now?: number } = {}): Promise<FssCatalog> {
  const key = apiKey();
  if (!key) return { status: "disabled", products: [], fetchedAt: null, error: null };
  const now = options.now ?? Date.now();
  if (!options.force) {
    if (cache && now - cache.fetchedAt < CACHE_TTL_MS) return snapshot("live");
    if (failure && now - failure.at < RETRY_AFTER_MS) return snapshot(cache ? "stale" : "unavailable");
  }
  try {
    // 여러 요청이 동시에 와도 금감원 조회는 한 번만 합니다.
    inflight ??= load(key).finally(() => {
      inflight = null;
    });
    const products = await inflight;
    cache = { products, fetchedAt: now };
    failure = null;
    return snapshot("live");
  } catch (error) {
    failure = { at: now, message: messageOf(error) };
    console.error(`[FSS] 공시 상품 조회 실패: ${failure.message}`);
    if (options.force) throw error;
    return snapshot(cache ? "stale" : "unavailable");
  }
}

/** 테스트용: 메모리에 들고 있던 정보를 비웁니다. */
export function resetFssCatalog(): void {
  cache = null;
  failure = null;
  inflight = null;
}
