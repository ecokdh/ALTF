/**
 * 비교 화면 계산 (순수 함수)
 * 서버가 준 상품·금리 목록 + 사용자 입력(금액·기간·과세·우대조건 선택)
 *   → 상품별 세후 실수령액을 계산해 많은 순으로 정렬합니다.
 * 정렬 기준이 사용자 입력에 따라 바뀌므로 서버가 아니라 클라이언트에서 계산합니다.
 */
import { calcMaturity, effectiveRate, TAX_RATES, type MaturityResult } from './interest';
import type { CompareInput, Product, ProductCondition, ProductOption, TaxType } from '../types';

export const TERM_OPTIONS = [3, 6, 12, 24, 36, 60] as const;
export const MAX_COMPARE = 3;

export const TAX_LABELS: Record<TaxType, string> = {
  normal: `일반과세 ${TAX_RATES.normal * 100}%`,
  preferential: `세금우대 ${TAX_RATES.preferential * 100}%`,
  taxFree: '비과세',
};

export const DEFAULT_INPUT: CompareInput = {
  productType: 'savings',
  amount: 300_000,
  months: 12,
  taxType: 'normal',
  bank: '',
  keyword: '',
};

/** 상품별로 사용자가 체크한 우대조건 id 목록 */
export type ConditionSelection = Record<number, number[]>;

export interface CompareRow {
  product: Product;
  option: ProductOption;
  baseRate: number;
  appliedRate: number;
  result: MaturityResult;
  rank: number;
  /** 1위와의 세후 수령액 차이 (원) */
  gapFromTop: number;
  /** 입력 금액이 상품 가입 한도를 넘는지 (넘으면 한도까지만 계산) */
  overLimit: boolean;
  /** 실제 계산에 쓴 금액: 입력 금액과 가입 한도 중 작은 값 (적금은 월 납입액) */
  appliedAmount: number;
}

/** 가입 한도를 넘는 금액은 넣을 수 없으므로 한도까지만 계산합니다. */
export function cappedAmount(product: Pick<Product, 'maxLimit'>, amount: number): number {
  return product.maxLimit !== null && product.maxLimit > 0 ? Math.min(amount, product.maxLimit) : amount;
}

/** URL 쿼리 → 비교 입력. 잘못된 값은 기본값으로 되돌려 화면이 깨지지 않게 합니다. */
export function parseCompareInput(params: URLSearchParams): CompareInput {
  const type = params.get('type');
  const tax = params.get('tax');
  const amount = Number(params.get('amount'));
  const months = Number(params.get('months'));
  return {
    productType: type === 'deposit' || type === 'savings' ? type : DEFAULT_INPUT.productType,
    amount:
      Number.isInteger(amount) && amount > 0 && amount <= 10_000_000_000 ? amount : DEFAULT_INPUT.amount,
    months: Number.isInteger(months) && months >= 1 && months <= 120 ? months : DEFAULT_INPUT.months,
    taxType: tax && tax in TAX_RATES ? (tax as TaxType) : DEFAULT_INPUT.taxType,
    bank: params.get('bank')?.trim() ?? '',
    keyword: (params.get('q') ?? '').trim().slice(0, 50),
  };
}

/** 비교 입력 → URL 쿼리 (새로고침·링크 공유 시 같은 결과가 나오도록) */
export function toSearchParams(input: CompareInput): URLSearchParams {
  const params = new URLSearchParams({
    type: input.productType,
    amount: String(input.amount),
    months: String(input.months),
    tax: input.taxType,
  });
  if (input.bank) params.set('bank', input.bank);
  if (input.keyword) params.set('q', input.keyword);
  return params;
}

/** 기본금리 + 내가 고른 우대조건 (최고금리 상한). 기본금리가 공시에 없으면 최고금리를 씁니다. */
export function rateFor(
  option: ProductOption,
  conditions: ProductCondition[],
  selectedIds: number[] = [],
): { baseRate: number; appliedRate: number } {
  const baseRate = option.baseRate ?? option.maxRate;
  const appliedRate = effectiveRate({
    baseRate,
    maxRate: option.maxRate,
    conditions: conditions.map((c) => ({ id: String(c.id), rate: c.rate })),
    selectedIds: selectedIds.map(String),
  });
  return { baseRate, appliedRate };
}

/** 한 상품에서 입력 기간에 맞는 옵션 중 세후 수령액이 가장 큰 것을 고릅니다. (단리·복리 옵션이 함께 있을 때) */
export function evaluateProduct(
  product: Product,
  input: Pick<CompareInput, 'amount' | 'months' | 'taxType'>,
  selectedIds: number[] = [],
): Omit<CompareRow, 'rank' | 'gapFromTop'> | null {
  let best: Omit<CompareRow, 'rank' | 'gapFromTop'> | null = null;
  const appliedAmount = cappedAmount(product, input.amount);
  for (const option of product.options) {
    if (option.saveTerm !== input.months) continue;
    const { baseRate, appliedRate } = rateFor(option, product.conditions, selectedIds);
    const result = calcMaturity({
      productType: product.productType,
      amount: appliedAmount,
      annualRate: appliedRate,
      months: input.months,
      interestType: option.interestType,
      taxType: input.taxType,
    });
    if (!best || result.total > best.result.total) {
      best = {
        product,
        option,
        baseRate,
        appliedRate,
        result,
        overLimit: appliedAmount < input.amount,
        appliedAmount,
      };
    }
  }
  return best;
}

/** 검색어가 상품명이나 은행명에 들어 있는지 (띄어쓰기·대소문자 무시) */
export function matchesKeyword(product: Pick<Product, 'productName' | 'bankName'>, keyword = ''): boolean {
  const normalize = (text: string) => text.replace(/\s+/g, '').toLowerCase();
  const word = normalize(keyword);
  return !word || normalize(product.productName + product.bankName).includes(word);
}

/** 세후 수령액이 많은 순으로 정렬한 비교 목록 */
export function buildComparison(
  products: Product[],
  input: CompareInput,
  selection: ConditionSelection = {},
): CompareRow[] {
  const rows = products
    .filter(
      (p) =>
        p.productType === input.productType &&
        (!input.bank || p.bankName === input.bank) &&
        matchesKeyword(p, input.keyword),
    )
    .flatMap((p) => {
      const row = evaluateProduct(p, input, selection[p.id]);
      return row ? [row] : [];
    })
    .sort(
      (a, b) =>
        b.result.total - a.result.total ||
        b.appliedRate - a.appliedRate ||
        a.product.productName.localeCompare(b.product.productName, 'ko'),
    );
  const top = rows[0]?.result.total ?? 0;
  return rows.map((row, index) => ({ ...row, rank: index + 1, gapFromTop: top - row.result.total }));
}

/** 우대조건 체크 토글 */
export function toggleCondition(
  selection: ConditionSelection,
  productId: number,
  conditionId: number,
): ConditionSelection {
  const current = selection[productId] ?? [];
  const next = current.includes(conditionId)
    ? current.filter((id) => id !== conditionId)
    : [...current, conditionId];
  return { ...selection, [productId]: next };
}

/** 비교함 담기/빼기 (최대 3개). 가득 찼으면 그대로 돌려줍니다. */
export function toggleCompare(ids: number[], productId: number, max = MAX_COMPARE): number[] {
  if (ids.includes(productId)) return ids.filter((id) => id !== productId);
  return ids.length >= max ? ids : [...ids, productId];
}

export const INTEREST_LABELS = { S: '단리', M: '월복리' } as const;
export const RESERVE_LABELS = { S: '정액적립', F: '자유적립', '': '' } as const;
export const JOIN_DENY_LABELS = { '1': '제한없음', '2': '서민전용', '3': '일부제한' } as const;
