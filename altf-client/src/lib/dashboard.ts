/**
 * 내 상품(만기 관리) 대시보드 계산 (순수 함수)
 * 날짜는 시간대 영향을 받지 않도록 'YYYY-MM-DD' 문자열과 UTC 자정으로만 계산합니다.
 */
import { calcMaturity, TAX_RATES, type MaturityResult } from './interest';
import type { CompareInput, InterestType, MyProduct, MyProductInput, ProductType, TaxType } from '../types';

const DAY = 24 * 60 * 60 * 1000;
const toUtc = (date: string): number => {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d);
};

/** 가입일 + n개월 = 만기일. 그 달에 없는 날(1/31 + 1개월)은 말일로 맞춥니다. (서버와 같은 규칙) */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

/** 브라우저 현지 날짜 (한국에서 쓰면 KST 기준 오늘) */
export function todayString(now = new Date()): string {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY);
}

export interface MaturityStatus {
  /** 0 ~ 1 */
  progress: number;
  /** 만기까지 남은 일수 (지났으면 음수) */
  daysLeft: number;
  matured: boolean;
  /** 아직 시작 전(가입일이 미래) */
  upcoming: boolean;
}

export function maturityStatus(
  item: Pick<MyProduct, 'startDate' | 'maturityDate'>,
  today: string,
): MaturityStatus {
  const total = Math.max(1, daysBetween(item.startDate, item.maturityDate));
  const elapsed = daysBetween(item.startDate, today);
  const daysLeft = daysBetween(today, item.maturityDate);
  return {
    progress: Math.min(1, Math.max(0, elapsed / total)),
    daysLeft,
    matured: daysLeft <= 0,
    upcoming: elapsed < 0,
  };
}

/** "D-30", "D-Day", "만기 3일 지남" */
export function dDayLabel(daysLeft: number): string {
  if (daysLeft > 0) return `D-${daysLeft}`;
  if (daysLeft === 0) return 'D-Day';
  return `만기 ${-daysLeft}일 지남`;
}

export function expectedPayout(
  item: Pick<MyProduct, 'productType' | 'amount' | 'appliedRate' | 'months' | 'interestType' | 'taxType'>,
): MaturityResult {
  return calcMaturity({
    productType: item.productType,
    amount: item.amount,
    annualRate: item.appliedRate,
    months: item.months,
    interestType: item.interestType,
    taxType: item.taxType,
  });
}

export interface DashboardSummary {
  count: number;
  activeCount: number;
  totalPrincipal: number;
  totalNetInterest: number;
  totalAtMaturity: number;
  /** 아직 만기 전인 상품 중 가장 먼저 만기되는 것 */
  next: (MyProduct & { daysLeft: number }) | null;
}

export function summarize(items: MyProduct[], today: string): DashboardSummary {
  let totalPrincipal = 0;
  let totalNetInterest = 0;
  let next: DashboardSummary['next'] = null;
  let activeCount = 0;
  for (const item of items) {
    const payout = expectedPayout(item);
    totalPrincipal += payout.principal;
    totalNetInterest += payout.netInterest;
    const { daysLeft, matured } = maturityStatus(item, today);
    if (!matured) {
      activeCount += 1;
      if (!next || daysLeft < next.daysLeft) next = { ...item, daysLeft };
    }
  }
  return {
    count: items.length,
    activeCount,
    totalPrincipal,
    totalNetInterest,
    totalAtMaturity: totalPrincipal + totalNetInterest,
    next,
  };
}

/** 정렬: 만기 전 상품은 만기가 가까운 순, 만기 지난 상품은 맨 뒤 */
export function sortForDashboard(items: MyProduct[], today: string): MyProduct[] {
  return [...items].sort((a, b) => {
    const am = maturityStatus(a, today).matured;
    const bm = maturityStatus(b, today).matured;
    if (am !== bm) return am ? 1 : -1;
    return a.maturityDate.localeCompare(b.maturityDate) || a.id - b.id;
  });
}

/** 비교·상세 화면 → 내 상품 등록 폼으로 넘길 값 (URL 쿼리) */
export function registerHref(p: {
  productId: number;
  appliedRate: number;
  interestType: InterestType;
  input: Pick<CompareInput, 'amount' | 'months' | 'taxType'>;
}): string {
  const params = new URLSearchParams({
    add: '1',
    productId: String(p.productId),
    amount: String(p.input.amount),
    months: String(p.input.months),
    rate: String(p.appliedRate),
    interest: p.interestType,
    tax: p.input.taxType,
  });
  return `/my?${params.toString()}`;
}

/** URL 쿼리 → 등록 폼 초기값. 잘못된 값은 빼서 폼 기본값을 씁니다. */
export function parseRegisterPrefill(params: URLSearchParams): Partial<MyProductInput> {
  const prefill: Partial<MyProductInput> = {};
  const productId = Number(params.get('productId'));
  if (Number.isInteger(productId) && productId > 0) prefill.productId = productId;
  const amount = Number(params.get('amount'));
  if (Number.isInteger(amount) && amount > 0) prefill.amount = amount;
  const months = Number(params.get('months'));
  if (Number.isInteger(months) && months >= 1 && months <= 120) prefill.months = months;
  const rate = Number(params.get('rate'));
  if (params.get('rate') && Number.isFinite(rate) && rate >= 0 && rate <= 100) prefill.appliedRate = rate;
  const interest = params.get('interest');
  if (interest === 'S' || interest === 'M') prefill.interestType = interest;
  const tax = params.get('tax');
  if (tax && tax in TAX_RATES) prefill.taxType = tax as TaxType;
  const type = params.get('type');
  if (type === 'deposit' || type === 'savings') prefill.productType = type as ProductType;
  return prefill;
}

export interface MaturityAlert {
  item: MyProduct;
  daysLeft: number;
}

/**
 * 만기 알림 (원페이저 P2): 만기가 withinDays일 안으로 다가왔거나, 최근 7일 안에 만기가 지난 상품.
 * 가까운 순으로 정렬합니다. (만기가 지난 지 오래된 상품은 이미 확인했다고 보고 알리지 않음)
 */
export function maturityAlerts(items: MyProduct[], today: string, withinDays = 30): MaturityAlert[] {
  return items
    .map((item) => ({ item, daysLeft: daysBetween(today, item.maturityDate) }))
    .filter(({ daysLeft }) => daysLeft <= withinDays && daysLeft >= -7)
    .sort((a, b) => a.daysLeft - b.daysLeft || a.item.id - b.item.id);
}
