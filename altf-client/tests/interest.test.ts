import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTax,
  calcMaturity,
  depositInterest,
  effectiveRate,
  formatWon,
  savingsInterest,
  type TaxType,
} from '../src/lib/interest.ts';

describe('적금 (원페이저 예시: 월 30만 원 × 12개월, 단리)', () => {
  const base = { productType: 'savings', amount: 300_000, months: 12 } as const;

  test('연 3.5% → 세전 68,250원, 세후 이자 57,740원', () => {
    assert.deepEqual(calcMaturity({ ...base, annualRate: 3.5 }), {
      principal: 3_600_000,
      interest: 68_250,
      tax: 10_510,
      netInterest: 57_740,
      total: 3_657_740,
    });
  });

  test('연 3.4% → 세후 이자 56,090원', () => {
    assert.equal(calcMaturity({ ...base, annualRate: 3.4 }).netInterest, 56_090);
  });

  test('연 3.0% / 2.9% → 49,491원 / 47,842원 (원페이저는 10원 단위 반올림 표기)', () => {
    assert.equal(calcMaturity({ ...base, annualRate: 3.0 }).netInterest, 49_491);
    assert.equal(calcMaturity({ ...base, annualRate: 2.9 }).netInterest, 47_842);
  });

  test('월복리가 단리보다 이자가 많다', () => {
    const p = { monthly: 300_000, annualRate: 3.5, months: 12 };
    assert.ok(savingsInterest({ ...p, interestType: 'M' }) > savingsInterest({ ...p, interestType: 'S' }));
  });
});

describe('예금', () => {
  test('1,000만 원 × 연 3.5% × 12개월 단리 → 세후 이자 296,100원', () => {
    const r = calcMaturity({ productType: 'deposit', amount: 10_000_000, annualRate: 3.5, months: 12 });
    assert.equal(r.interest, 350_000);
    assert.equal(r.tax, 53_900);
    assert.equal(r.total, 10_296_100);
  });

  test('6개월 단리는 1년 이자의 절반', () => {
    assert.equal(depositInterest({ principal: 10_000_000, annualRate: 3.5, months: 6 }), 175_000);
  });

  test('월복리: 1,000만 원 × 연 3.6% × 12개월', () => {
    const interest = depositInterest({
      principal: 10_000_000,
      annualRate: 3.6,
      months: 12,
      interestType: 'M',
    });
    assert.equal(interest, Math.floor(10_000_000 * (1.003 ** 12 - 1)));
    assert.ok(interest > 360_000);
  });
});

describe('세금', () => {
  test('비과세는 세금 0원', () => {
    assert.deepEqual(applyTax(68_250, 'taxFree'), { tax: 0, netInterest: 68_250 });
  });

  test('세금우대 9.5%', () => {
    assert.deepEqual(applyTax(100_000, 'preferential'), { tax: 9_500, netInterest: 90_500 });
  });

  test('알 수 없는 과세 유형은 에러', () => {
    // 잘못된 값이 런타임에 들어오는 경우를 검사합니다.
    assert.throws(() => applyTax(1000, 'foo' as TaxType));
  });
});

describe('우대금리 반영', () => {
  const product = {
    baseRate: 2.0,
    maxRate: 2.6,
    conditions: [
      { id: 'salary', rate: 0.1 }, // 급여이체
      { id: 'card', rate: 0.2 }, // 카드 실적
      { id: 'new', rate: 0.5 }, // 첫 거래
    ],
  };

  test('선택한 조건만 더한다 (0.1 + 0.2 부동소수점 오차 없음)', () => {
    assert.equal(effectiveRate({ ...product, selectedIds: ['salary', 'card'] }), 2.3);
  });

  test('최고금리를 넘지 않는다', () => {
    assert.equal(effectiveRate({ ...product, selectedIds: ['salary', 'card', 'new'] }), 2.6);
  });

  test('아무것도 고르지 않으면 기본금리', () => {
    assert.equal(effectiveRate({ ...product, selectedIds: [] }), 2.0);
  });
});

describe('입력 검증과 표시', () => {
  test('0원이나 음수 기간은 RangeError', () => {
    assert.throws(() => savingsInterest({ monthly: 0, annualRate: 3, months: 12 }), RangeError);
    assert.throws(() => depositInterest({ principal: 1000, annualRate: 3, months: -1 }), RangeError);
  });

  test('formatWon은 천 단위 콤마를 붙인다', () => {
    assert.equal(formatWon(3_657_740), '3,657,740원');
  });
});
