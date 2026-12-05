/**
 * ALTF 이자 계산 모듈 (순수 함수: 화면·상태를 건드리지 않고 숫자만 계산합니다)
 *
 * - 금리는 금감원 공시 API와 같은 "연 %" 단위로 받습니다. (예: 3.5 → 연 3.5%)
 * - 이자 유형은 공시 API의 intr_rate_type 값을 따릅니다. 'S' = 단리, 'M' = 월복리
 * - 원 미만은 절사합니다.
 *
 * 은행마다 세금 계산 시 10원 단위 절사 방식이 조금씩 달라
 * 실제 지급액과 몇십 원 차이가 날 수 있습니다. (화면에 "예상" 금액으로 표기)
 */

/** 과세 유형별 세율 */
export const TAX_RATES = {
  normal: 0.154, // 일반과세: 소득세 14% + 지방소득세 1.4%
  preferential: 0.095, // 세금우대 (농특세 포함 9.5%)
  taxFree: 0, // 비과세 (청년도약계좌 등)
} as const;

export type TaxType = keyof typeof TAX_RATES;
export type InterestType = 'S' | 'M';
export type ProductType = 'deposit' | 'savings';

export interface MaturityInput {
  productType: ProductType;
  /** 예금: 예치금 / 적금: 월 납입액 */
  amount: number;
  /** 연 % */
  annualRate: number;
  months: number;
  interestType?: InterestType;
  taxType?: TaxType;
}

export interface MaturityResult {
  principal: number;
  interest: number;
  tax: number;
  netInterest: number;
  total: number;
}

export interface PreferentialCondition {
  id: string;
  /** 가산 금리 (%p) */
  rate: number;
}

// 부동소수점 오차(예: 68249.99999) 때문에 1원이 깎이지 않도록 보정
const floorWon = (v: number): number => Math.floor(v + 1e-6);

function assertPositive(name: string, value: number): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name}은(는) 0보다 커야 합니다: ${value}`);
  }
}

/** 정기예금 세전 이자 (한 번에 목돈 예치) */
export function depositInterest(p: {
  principal: number;
  annualRate: number;
  months: number;
  interestType?: InterestType;
}): number {
  const { principal, annualRate, months, interestType = 'S' } = p;
  assertPositive('예치금', principal);
  assertPositive('기간', months);
  const r = annualRate / 100;
  if (interestType === 'M') {
    return floorWon(principal * ((1 + r / 12) ** months - 1));
  }
  return floorWon((principal * r * months) / 12);
}

/**
 * 정기적금 세전 이자 (매월 같은 금액 납입, 매월 초 납입 가정)
 * k번째 달에 넣은 돈은 (months - k + 1)개월 동안 이자가 붙습니다.
 */
export function savingsInterest(p: {
  monthly: number;
  annualRate: number;
  months: number;
  interestType?: InterestType;
}): number {
  const { monthly, annualRate, months, interestType = 'S' } = p;
  assertPositive('월 납입액', monthly);
  assertPositive('기간', months);
  const r = annualRate / 100;
  if (interestType === 'M') {
    let sum = 0;
    for (let remain = 1; remain <= months; remain++) {
      sum += monthly * ((1 + r / 12) ** remain - 1);
    }
    return floorWon(sum);
  }
  // 단리: 월 납입액 × 연이율 × (n(n+1)/2) / 12
  return floorWon((monthly * r * ((months * (months + 1)) / 2)) / 12);
}

/** 세금 계산 */
export function applyTax(
  interest: number,
  taxType: TaxType = 'normal',
): { tax: number; netInterest: number } {
  const rate: number | undefined = TAX_RATES[taxType];
  if (rate === undefined) throw new Error(`알 수 없는 과세 유형: ${taxType}`);
  const tax = floorWon(interest * rate);
  return { tax, netInterest: interest - tax };
}

/** 만기 예상 수령액 (비교 목록·대시보드에서 쓰는 메인 함수) */
export function calcMaturity({
  productType,
  amount,
  annualRate,
  months,
  interestType = 'S',
  taxType = 'normal',
}: MaturityInput): MaturityResult {
  let principal: number;
  let interest: number;
  if (productType === 'deposit') {
    principal = amount;
    interest = depositInterest({ principal: amount, annualRate, months, interestType });
  } else if (productType === 'savings') {
    principal = amount * months;
    interest = savingsInterest({ monthly: amount, annualRate, months, interestType });
  } else {
    throw new Error(`알 수 없는 상품 유형: ${String(productType)}`);
  }
  const { tax, netInterest } = applyTax(interest, taxType);
  return { principal, interest, tax, netInterest, total: principal + netInterest };
}

/** 내가 채울 수 있는 우대조건만 반영한 적용 금리 */
export function effectiveRate(p: {
  baseRate: number;
  /** 최고 우대금리. 없으면 상한 없음 */
  maxRate?: number;
  conditions: PreferentialCondition[];
  selectedIds: string[];
}): number {
  const { baseRate, maxRate = Infinity, conditions, selectedIds } = p;
  const selected = new Set(selectedIds);
  const bonus = conditions.filter((c) => selected.has(c.id)).reduce((sum, c) => sum + c.rate, 0);
  // 0.1 + 0.2 같은 부동소수점 오차 정리 (소수 둘째 자리까지)
  const rate = Math.round((baseRate + bonus) * 100) / 100;
  return Math.min(rate, maxRate);
}

/** 화면 표시용: 12345 → "12,345원" */
export function formatWon(value: number): string {
  return `${value.toLocaleString('ko-KR')}원`;
}
