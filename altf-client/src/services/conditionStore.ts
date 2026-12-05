import type { ConditionSelection } from '../lib/compare';
import { cleanMyConditionTypes } from '../lib/myConditions';

// "내가 채울 수 있는 우대조건"은 개인 정보라 서버에 보내지 않고 이 브라우저에만 저장합니다.
// (비교 화면과 상세 화면이 같은 선택을 공유합니다)
const KEY = 'altf:selectedConditions';

function isSelection(value: unknown): value is ConditionSelection {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  return Object.entries(value).every(
    ([key, ids]) => /^\d+$/.test(key) && Array.isArray(ids) && ids.every((id) => Number.isInteger(id)),
  );
}

export function readConditionSelection(): ConditionSelection {
  try {
    const saved = localStorage.getItem(KEY);
    const parsed: unknown = saved === null ? {} : JSON.parse(saved);
    // 형식이 깨진 값은 버리고 빈 선택으로 시작합니다.
    return isSelection(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function saveConditionSelection(selection: ConditionSelection): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(selection));
  } catch {
    // 사생활 보호 모드 등으로 저장할 수 없어도 화면 동작에는 문제가 없습니다.
  }
}

// "내 조건"(급여이체·첫 거래 등 종류)도 이 브라우저에만 저장합니다.
const MY_TYPES_KEY = 'altf:myConditionTypes';

export function readMyConditionTypes(): string[] {
  try {
    const saved = localStorage.getItem(MY_TYPES_KEY);
    return cleanMyConditionTypes(saved === null ? [] : JSON.parse(saved));
  } catch {
    return [];
  }
}

export function saveMyConditionTypes(types: string[]): void {
  try {
    localStorage.setItem(MY_TYPES_KEY, JSON.stringify(types));
  } catch {
    // 저장할 수 없어도 화면 동작에는 문제가 없습니다.
  }
}
