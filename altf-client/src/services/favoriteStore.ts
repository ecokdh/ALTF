import { isFavoriteIds } from './validation';

// 관심 상품(5·8주차 "좋아요"와 같은 방식)은 로그인 없이도 쓰도록 이 브라우저에만 저장합니다.
// 저장된 JSON은 실행 시간에 형식을 검사하고, 깨졌으면 빈 목록으로 시작합니다.
const KEY = 'altf:favorites';

export function readFavorites(): number[] {
  try {
    const saved = localStorage.getItem(KEY);
    const parsed: unknown = saved === null ? [] : JSON.parse(saved);
    return isFavoriteIds(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveFavorites(ids: number[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // 저장할 수 없어도 화면 동작에는 문제가 없습니다.
  }
}

/** 관심 상품 추가/해제 (순수 함수) */
export function toggleFavorite(ids: number[], productId: number): number[] {
  return ids.includes(productId) ? ids.filter((id) => id !== productId) : [...ids, productId];
}
