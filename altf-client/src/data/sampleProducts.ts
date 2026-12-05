import type { EntityId, Product, ProductFilters } from '../types';

// altf-server/supabase/seed.sql과 같은 샘플 상품입니다. (은행명은 가상의 A·B·C·D)
// 서버 없이 화면을 시연하거나 테스트할 때 사용합니다.
const base = {
  source: 'manual',
  joinMember: '실명의 개인',
  joinDeny: '1',
  maturityInterest: '',
  etcNote: '샘플 데이터',
  maxLimit: null,
  disclosureMonth: '',
  syncedAt: null,
  isPublished: true,
  conditions: [] as Product['conditions'],
} as const;

const PRODUCTS: Product[] = [
  {
    ...base,
    id: 1,
    productType: 'savings',
    bankName: 'A은행',
    productName: 'A 스마트 적금',
    joinWay: ['인터넷', '스마트폰'],
    maxLimit: 1_000_000,
    specialCondition: '1. 급여이체 실적 0.3%p 2. 카드 결제 실적 0.2%p',
    options: [
      { saveTerm: 6, interestType: 'S', reserveType: 'S', baseRate: 2.8, maxRate: 3.3 },
      { saveTerm: 12, interestType: 'S', reserveType: 'S', baseRate: 3.0, maxRate: 3.5 },
      { saveTerm: 24, interestType: 'S', reserveType: 'S', baseRate: 3.1, maxRate: 3.6 },
    ],
    conditions: [
      { id: 1, label: '급여이체 실적', rate: 0.3 },
      { id: 2, label: '카드 결제 실적', rate: 0.2 },
    ],
  },
  {
    ...base,
    id: 2,
    productType: 'savings',
    bankName: 'B저축은행',
    productName: 'B 정기적금',
    joinWay: ['영업점', '스마트폰'],
    maxLimit: 3_000_000,
    specialCondition: '1. 첫 거래 고객 0.4%p',
    options: [
      { saveTerm: 12, interestType: 'S', reserveType: 'S', baseRate: 3.0, maxRate: 3.4 },
      { saveTerm: 24, interestType: 'S', reserveType: 'S', baseRate: 3.2, maxRate: 3.6 },
    ],
    conditions: [{ id: 3, label: '첫 거래 고객', rate: 0.4 }],
  },
  {
    ...base,
    id: 3,
    productType: 'savings',
    bankName: 'C은행',
    productName: 'C 자유적금',
    joinWay: ['인터넷', '스마트폰'],
    specialCondition: '1. 자동이체 등록 0.1%p 2. 마케팅 동의 0.1%p',
    options: [
      { saveTerm: 12, interestType: 'S', reserveType: 'F', baseRate: 2.8, maxRate: 3.0 },
      { saveTerm: 12, interestType: 'M', reserveType: 'F', baseRate: 2.8, maxRate: 3.0 },
    ],
    conditions: [
      { id: 4, label: '자동이체 등록', rate: 0.1 },
      { id: 5, label: '마케팅 동의', rate: 0.1 },
    ],
  },
  {
    ...base,
    id: 4,
    productType: 'savings',
    bankName: 'D은행',
    productName: 'D 기본 적금',
    joinWay: ['영업점'],
    joinMember: '제한없음',
    specialCondition: '없음',
    options: [{ saveTerm: 12, interestType: 'S', reserveType: 'S', baseRate: 2.9, maxRate: 2.9 }],
  },
  {
    ...base,
    id: 5,
    productType: 'deposit',
    bankName: 'A은행',
    productName: 'A 정기예금',
    joinWay: ['인터넷', '스마트폰'],
    specialCondition: '1. 비대면 가입 0.2%p',
    options: [
      { saveTerm: 6, interestType: 'S', reserveType: '', baseRate: 3.0, maxRate: 3.2 },
      { saveTerm: 12, interestType: 'S', reserveType: '', baseRate: 3.3, maxRate: 3.5 },
    ],
    conditions: [{ id: 6, label: '비대면 가입', rate: 0.2 }],
  },
  {
    ...base,
    id: 6,
    productType: 'deposit',
    bankName: 'B저축은행',
    productName: 'B 회전예금',
    joinWay: ['영업점'],
    specialCondition: '없음',
    options: [
      { saveTerm: 12, interestType: 'M', reserveType: '', baseRate: 3.4, maxRate: 3.4 },
      { saveTerm: 24, interestType: 'M', reserveType: '', baseRate: 3.5, maxRate: 3.5 },
    ],
  },
  {
    ...base,
    id: 7,
    productType: 'savings',
    bankName: '정책상품',
    productName: '청년 우대적금 (예시)',
    joinWay: ['은행 앱'],
    joinMember: '만 19~34세 청년 (소득 요건 있음)',
    maxLimit: 700_000,
    specialCondition: '1. 소득 요건 충족 시 정부 기여금 별도',
    etcNote: '정책 상품 예시 · 실제 조건은 공식 안내를 확인하세요',
    options: [{ saveTerm: 60, interestType: 'S', reserveType: 'F', baseRate: 4.5, maxRate: 6.0 }],
    conditions: [
      { id: 7, label: '소득 요건 우대', rate: 0.5 },
      { id: 8, label: '급여이체 실적', rate: 0.6 },
      { id: 9, label: '마케팅 동의', rate: 0.4 },
    ],
  },
];

/** 서버의 GET /api/products와 같은 규칙으로 거릅니다. */
export function sampleProducts({ type, term, bank }: ProductFilters = {}): Product[] {
  return structuredClone(
    PRODUCTS.filter(
      (p) =>
        (!type || p.productType === type) &&
        (!bank || p.bankName === bank) &&
        (!term || p.options.some((o) => o.saveTerm === term)),
    ),
  );
}

export function sampleBanks(): string[] {
  return [...new Set(PRODUCTS.map((p) => p.bankName))].sort((a, b) => a.localeCompare(b, 'ko'));
}

export function sampleProductById(id: EntityId): Product {
  const product = PRODUCTS.find((p) => String(p.id) === String(id));
  if (!product) throw new Error('상품을 찾을 수 없습니다.');
  return structuredClone(product);
}
