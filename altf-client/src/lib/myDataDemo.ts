/**
 * 마이데이터 연동 시연 (원페이저 03 P3)
 * 실제 마이데이터는 금융위원회 본허가를 받은 사업자만 할 수 있어, 금융기관에 연결하지 않고
 * "가입한 예·적금을 자동으로 불러오는 흐름"만 가상 데이터로 보여 줍니다. 외부로 아무것도 보내지 않습니다.
 */
import { addMonths } from './dashboard';
import type { MyProductInput } from '../types';

export const DEMO_MEMO = '마이데이터 시연 (가상 데이터)';

export interface DemoInstitution {
  key: string;
  name: string;
}

/** 시연용 가상 기관 (실제 은행 이름을 쓰지 않습니다) */
export const DEMO_INSTITUTIONS: DemoInstitution[] = [
  { key: 'a', name: 'A은행(시연)' },
  { key: 'b', name: 'B저축은행(시연)' },
  { key: 'c', name: 'C은행(시연)' },
];

function addDays(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * 고른 기관의 가상 계좌 목록. 오늘 날짜를 기준으로 만들어 만기 알림·진행률이 자연스럽게 보이게 합니다.
 * (A은행 정기예금은 20일 뒤 만기 → 만기 알림 시연)
 */
export function demoAccounts(institutionKeys: string[], today: string): MyProductInput[] {
  const base = (input: Omit<MyProductInput, 'productId' | 'taxType' | 'memo'> & Partial<MyProductInput>) =>
    ({ productId: null, taxType: 'normal', memo: DEMO_MEMO, ...input }) as MyProductInput;
  const all: Record<string, MyProductInput[]> = {
    a: [
      base({
        productType: 'deposit',
        bankName: 'A은행(시연)',
        productName: '시연 정기예금',
        amount: 10_000_000,
        appliedRate: 3.2,
        months: 12,
        interestType: 'S',
        startDate: addDays(addMonths(today, -12), 20),
      }),
      base({
        productType: 'deposit',
        bankName: 'A은행(시연)',
        productName: '시연 회전예금',
        amount: 5_000_000,
        appliedRate: 2.9,
        months: 6,
        interestType: 'M',
        startDate: addMonths(today, -2),
      }),
    ],
    b: [
      base({
        productType: 'savings',
        bankName: 'B저축은행(시연)',
        productName: '시연 자유적금',
        amount: 300_000,
        appliedRate: 3.8,
        months: 24,
        interestType: 'S',
        startDate: addMonths(today, -5),
      }),
    ],
    c: [
      base({
        productType: 'savings',
        bankName: 'C은행(시연)',
        productName: '시연 청년 적금',
        amount: 500_000,
        appliedRate: 4.5,
        months: 36,
        interestType: 'S',
        taxType: 'taxFree',
        startDate: addMonths(today, -14),
      }),
    ],
  };
  return institutionKeys.flatMap((key) => all[key] ?? []);
}

/** 이미 내 상품에 있는 계좌인지 (같은 은행·상품명·가입일) */
export function demoKey(item: Pick<MyProductInput, 'bankName' | 'productName' | 'startDate'>): string {
  return `${item.bankName}|${item.productName}|${item.startDate}`;
}
