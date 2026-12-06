import type { AdminProduct } from '../types';

/** 관리자가 손봐야 하는 상품: 원문이 있는데 우대조건이 없고, AI가 "나눌 조건 없음"으로 끝낸 것도 아님 */
export function needsWork(
  product: Pick<AdminProduct, 'conditions' | 'hasConditionText' | 'aiStatus'>,
): boolean {
  return product.conditions.length === 0 && product.hasConditionText && product.aiStatus !== 'empty';
}
