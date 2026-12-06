// 서버(altf-server/src/types/product.types.ts)의 API 응답과 같은 모양을 유지합니다.
import type { InterestType, ProductType, TaxType } from '../lib/interest';

export type { InterestType, ProductType, TaxType };
export type EntityId = number | string;

// 서버 응답의 JSON 본문은 data 안에 실제 결과를 담습니다.
export interface ApiResponse<T> {
  data: T;
}

export interface ProductOption {
  saveTerm: number;
  interestType: InterestType;
  /** 적금 적립방식: 'S' 정액적립 / 'F' 자유적립 / '' 예금 */
  reserveType: '' | 'S' | 'F';
  /** 기본금리(연 %). 공시에 없으면 null */
  baseRate: number | null;
  /** 최고 우대금리(연 %) */
  maxRate: number;
}

export interface ProductCondition {
  id: number;
  label: string;
  /** 가산 금리 (%p) */
  rate: number;
}

export interface Product {
  id: number;
  productType: ProductType;
  source: 'fss' | 'manual';
  bankName: string;
  productName: string;
  joinWay: string[];
  joinMember: string;
  /** 1 제한없음 / 2 서민전용 / 3 일부제한 */
  joinDeny: '1' | '2' | '3';
  specialCondition: string;
  maturityInterest: string;
  etcNote: string;
  maxLimit: number | null;
  disclosureMonth: string;
  syncedAt: string | null;
  /** 관리자 검수 후 노출 여부 (공개 API는 true만) */
  isPublished: boolean;
  options: ProductOption[];
  conditions: ProductCondition[];
}

/** 관리자 목록: 우대조건 AI 정리 결과(saved 저장·empty 나눌 조건 없음·review 검토 필요)와 원문 유무 */
export type ConditionAiStatus = 'saved' | 'empty' | 'review';
export interface AdminProduct extends Product {
  aiStatus: ConditionAiStatus | null;
  hasConditionText: boolean;
}

/** 우대조건 AI 일괄 정리 진행 상황 */
export interface ConditionBatchStatus {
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
  /** 아직 AI를 돌리지 않은 상품 수 */
  pending: number;
}

export interface ProductFilters {
  type?: ProductType;
  term?: number;
  bank?: string;
}

/** 내가 가입한 상품 (서버 /api/my-products 응답) */
export interface MyProduct {
  id: number;
  /** 비교 목록의 상품과 연결된 경우 그 id, 직접 입력한 상품은 null */
  productId: number | null;
  productType: ProductType;
  bankName: string;
  productName: string;
  /** 예금: 예치금 / 적금: 월 납입액 */
  amount: number;
  appliedRate: number;
  months: number;
  interestType: InterestType;
  taxType: TaxType;
  startDate: string;
  maturityDate: string;
  memo: string;
  createdAt: string;
}

/** 내 상품 등록·수정 요청 본문 */
export interface MyProductInput {
  productId: number | null;
  productType: ProductType;
  bankName: string;
  productName: string;
  amount: number;
  appliedRate: number;
  months: number;
  interestType: InterestType;
  taxType: TaxType;
  startDate: string;
  memo: string;
}

/** 비교 화면 입력값 (URL 쿼리와 동기화) */
export interface CompareInput {
  productType: ProductType;
  amount: number;
  months: number;
  taxType: TaxType;
  bank: string;
  /** 상품명·은행 검색어 (빈 문자열이면 전체) */
  keyword: string;
}

export type RequestKind = 'new' | 'correction';
export type RequestStatus = 'pending' | 'approved' | 'rejected';

/** 상품 제보·정정 요청 (서버 /api/requests 응답) */
export interface ProductRequest {
  id: number;
  kind: RequestKind;
  productId: number | null;
  productType: ProductType;
  bankName: string;
  productName: string;
  saveTerm: number | null;
  rate: number | null;
  content: string;
  status: RequestStatus;
  adminNote: string;
  reviewedAt: string | null;
  createdProductId: number | null;
  createdAt: string;
  /** 관리자 목록에서만 옵니다. */
  submitterName?: string;
}

export interface ProductRequestInput {
  kind: RequestKind;
  productId: number | null;
  productType: ProductType;
  bankName: string;
  productName: string;
  saveTerm: number | null;
  rate: number | null;
  content: string;
}

/** 인기 상품: 상품 정보 + 내 상품에 담은 사람 수 */
export type PopularProduct = Product & { holders: number };

/** 금감원 공시 정보 상태 (GET /api/products/source) — 출처 표시(오픈 API 약관 제9조 ④)에 씁니다. */
export interface FssSource {
  /** live: 최근 1시간 안에 받음 / stale: 다시 받기 실패, 직전 정보 / unavailable: 받지 못함 / disabled: 서버에 인증키 없음 */
  status: 'live' | 'stale' | 'unavailable' | 'disabled';
  fetchedAt: string | null;
  disclosureMonth: string | null;
  productCount: number;
  attribution: string;
}
