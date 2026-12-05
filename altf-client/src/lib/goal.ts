/**
 * 목표액 역산 (원페이저 P2): "만기에 ○○원을 받으려면 매월(또는 한 번에) 얼마를 넣어야 하나?"
 * 세후 수령액은 넣는 금액이 클수록 커지므로(단조 증가), 이분 탐색으로 목표 이상이 되는 가장 작은 금액을 찾습니다.
 * 이자·세금의 원 단위 절사까지 calcMaturity와 똑같이 반영됩니다.
 */
import {
  calcMaturity,
  type InterestType,
  type MaturityResult,
  type ProductType,
  type TaxType,
} from './interest';

export interface GoalInput {
  productType: ProductType;
  /** 만기에 받고 싶은 세후 금액 */
  target: number;
  annualRate: number;
  months: number;
  interestType?: InterestType;
  taxType?: TaxType;
}

export interface GoalResult {
  /** 적금: 월 납입액 / 예금: 예치금 (원) */
  amount: number;
  result: MaturityResult;
}

export function requiredAmount({
  productType,
  target,
  annualRate,
  months,
  interestType = 'S',
  taxType = 'normal',
}: GoalInput): GoalResult {
  if (!Number.isFinite(target) || target <= 0) throw new RangeError('목표 금액은 0보다 커야 합니다.');
  if (!Number.isInteger(months) || months <= 0) throw new RangeError('기간은 1개월 이상이어야 합니다.');
  if (!Number.isFinite(annualRate) || annualRate < 0) throw new RangeError('금리는 0 이상이어야 합니다.');
  const totalFor = (amount: number) =>
    calcMaturity({ productType, amount, annualRate, months, interestType, taxType });
  // 이자가 0이어도 원금만으로 목표에 닿는 금액이 상한입니다.
  let low = 1;
  let high = Math.ceil(productType === 'savings' ? target / months : target);
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (totalFor(mid).total >= target) high = mid;
    else low = mid + 1;
  }
  return { amount: low, result: totalFor(low) };
}
