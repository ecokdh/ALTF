/**
 * "내 조건" 일괄 적용 (원페이저 05 주요 화면: 우대조건을 한 번 고르고 [적용])
 * 은행마다 우대조건 이름이 달라서("급여이체 실적", "급여 이체 우대" …) 같은 종류끼리 묶는 낱말 목록으로 찾습니다.
 * 고른 종류에 해당하는 조건을 모든 상품에 한 번에 체크하고, 카드에서 하나씩 다시 고칠 수 있습니다.
 */
import type { ConditionSelection } from './compare';
import type { Product } from '../types';

export interface MyConditionType {
  key: string;
  label: string;
  /** 우대조건 이름에 이 낱말이 들어 있으면 같은 종류로 봅니다. (띄어쓰기·대소문자 무시) */
  keywords: string[];
  /** 낱말로 잡기 어려운 형태 (예: "1천만원 이상") */
  patterns?: RegExp[];
  /** 이 낱말이 있으면 이 종류가 아닙니다. (예: "카드 결제 10만원 이상"은 가입금액이 아님) */
  excludes?: string[];
}

export const MY_CONDITION_TYPES: MyConditionType[] = [
  { key: 'salary', label: '급여·연금', keywords: ['급여', '월급', '연금'] },
  { key: 'card', label: '카드 실적', keywords: ['카드'] },
  { key: 'newCustomer', label: '첫 거래·신규', keywords: ['첫거래', '첫가입', '신규', '최초'] },
  { key: 'autoTransfer', label: '자동이체', keywords: ['자동이체', '공과금', '관리비', '지로'] },
  { key: 'online', label: '비대면 가입', keywords: ['비대면', '인터넷', '모바일', '스마트폰'] },
  {
    key: 'marketing',
    label: '마케팅·정보 동의',
    keywords: ['마케팅', '개인정보', '신용정보', '정보동의', '알림동의'],
  },
  { key: 'youth', label: '청년·소득 요건', keywords: ['청년', '소득', '19~34', 'mz'] },
  {
    key: 'amount',
    label: '가입금액·잔액',
    keywords: ['잔액', '평잔', '가입금액', '예치금', '월부금', '납입금액', '월납입'],
    patterns: [/\d+(천|백)?만원이상/, /\d+억원이상/],
    excludes: ['카드', '결제', '급여', '연금', '이체'],
  },
  {
    key: 'keep',
    label: '재예치·만기 유지',
    keywords: [
      '재예치',
      '재가입',
      '자동연장',
      '만기연장',
      '만기유지',
      '만기까지',
      '만기해지',
      '목표금액',
      '지속적납입',
    ],
  },
  {
    key: 'family',
    label: '자녀·가족',
    keywords: ['자녀', '출산', '임신', '다자녀', '한부모', '가족', '아동', '다둥이'],
  },
];

const normalize = (text: string) => text.replace(/\s+/g, '').toLowerCase();

/** 우대조건 이름 → 해당하는 "내 조건" 종류들 */
export function conditionTypesOf(label: string): string[] {
  const text = normalize(label);
  return MY_CONDITION_TYPES.filter(
    (type) =>
      !type.excludes?.some((word) => text.includes(normalize(word))) &&
      (type.keywords.some((word) => text.includes(normalize(word))) ||
        type.patterns?.some((pattern) => pattern.test(text))),
  ).map((type) => type.key);
}

/**
 * 고른 "내 조건"을 모든 상품에 적용한 우대조건 선택을 만듭니다.
 * 상품마다 고른 종류에 해당하는 조건만 체크하고, 해당하지 않는 조건은 체크를 풉니다.
 */
export function applyMyConditions(products: Product[], myTypes: string[], current: ConditionSelection = {}) {
  const chosen = new Set(myTypes);
  const selection: ConditionSelection = { ...current };
  let matched = 0;
  for (const product of products) {
    const ids = product.conditions
      .filter((condition) => conditionTypesOf(condition.label).some((key) => chosen.has(key)))
      .map((condition) => condition.id);
    selection[product.id] = ids;
    if (ids.length > 0) matched += 1;
  }
  return { selection, matchedProducts: matched };
}

/** 저장된 "내 조건" 값 검사 (알 수 없는 종류는 버림) */
export function cleanMyConditionTypes(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const known = new Set(MY_CONDITION_TYPES.map((type) => type.key));
  return value.filter((key): key is string => typeof key === 'string' && known.has(key));
}
