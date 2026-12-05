import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { requiredAmount } from '../src/lib/goal.ts';
import { calcMaturity } from '../src/lib/interest.ts';

describe('목표액 역산', () => {
  test('원페이저 페르소나: 1년 뒤 세후 3,649,491원 → 월 30만 원 (3.0% 단리)', () => {
    const { amount, result } = requiredAmount({
      productType: 'savings',
      target: 3_649_491,
      annualRate: 3,
      months: 12,
    });
    assert.equal(amount, 300_000);
    assert.equal(result.total, 3_649_491);
  });

  test('찾은 금액은 목표 이상이고, 1원 적으면 목표에 못 미친다 (가장 작은 금액)', () => {
    const input = { productType: 'savings', target: 5_000_000, annualRate: 3.5, months: 12 } as const;
    const { amount, result } = requiredAmount(input);
    assert.ok(result.total >= 5_000_000);
    const less = calcMaturity({ productType: 'savings', amount: amount - 1, annualRate: 3.5, months: 12 });
    assert.ok(less.total < 5_000_000);
  });

  test('예금: 목표를 받으려면 한 번에 얼마를 넣어야 하는지', () => {
    const { amount, result } = requiredAmount({
      productType: 'deposit',
      target: 10_000_000,
      annualRate: 3.5,
      months: 12,
    });
    assert.ok(amount < 10_000_000);
    assert.ok(result.total >= 10_000_000);
    assert.equal(result.principal, amount);
  });

  test('금리 0%면 원금만으로 맞추고, 비과세면 필요한 금액이 줄어든다', () => {
    assert.equal(
      requiredAmount({ productType: 'savings', target: 1_200_000, annualRate: 0, months: 12 }).amount,
      100_000,
    );
    const normal = requiredAmount({ productType: 'savings', target: 5_000_000, annualRate: 4, months: 24 });
    const free = requiredAmount({
      productType: 'savings',
      target: 5_000_000,
      annualRate: 4,
      months: 24,
      taxType: 'taxFree',
    });
    assert.ok(free.amount < normal.amount);
  });

  test('잘못된 입력은 거부한다', () => {
    assert.throws(
      () => requiredAmount({ productType: 'savings', target: 0, annualRate: 3, months: 12 }),
      /목표 금액/,
    );
    assert.throws(
      () => requiredAmount({ productType: 'savings', target: 100, annualRate: 3, months: 0 }),
      /기간/,
    );
    assert.throws(
      () => requiredAmount({ productType: 'savings', target: 100, annualRate: -1, months: 12 }),
      /금리/,
    );
  });
});
