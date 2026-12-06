import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildComparison,
  DEFAULT_INPUT,
  evaluateProduct,
  parseCompareInput,
  rateFor,
  toggleCompare,
  toggleCondition,
  toSearchParams,
} from '../src/lib/compare.ts';
import { sampleBanks, sampleProductById, sampleProducts } from '../src/data/sampleProducts.ts';
import type { CompareInput } from '../src/types/index.ts';

const input: CompareInput = { ...DEFAULT_INPUT }; // 적금 · 월 30만 원 · 12개월 · 일반과세

describe('rateFor (내 우대금리 반영)', () => {
  const option = { saveTerm: 12, interestType: 'S', reserveType: 'S', baseRate: 3.0, maxRate: 3.5 } as const;
  const conditions = [
    { id: 1, label: '급여이체', rate: 0.3 },
    { id: 2, label: '카드 실적', rate: 0.4 },
  ];

  test('아무것도 고르지 않으면 기본금리', () => {
    assert.deepEqual(rateFor(option, conditions), { baseRate: 3.0, appliedRate: 3.0 });
  });
  test('고른 조건만 더한다', () => {
    assert.equal(rateFor(option, conditions, [1]).appliedRate, 3.3);
  });
  test('최고금리를 넘지 않는다', () => {
    assert.equal(rateFor(option, conditions, [1, 2]).appliedRate, 3.5);
  });
  test('공시에 기본금리가 없으면 최고금리를 쓴다', () => {
    assert.equal(rateFor({ ...option, baseRate: null }, []).appliedRate, 3.5);
  });
});

describe('evaluateProduct', () => {
  test('입력 기간의 옵션이 없으면 null', () => {
    assert.equal(evaluateProduct(sampleProductById(4), { ...input, months: 24 }), null);
  });
  test('같은 기간에 단리·복리가 있으면 수령액이 큰 월복리를 고른다', () => {
    const row = evaluateProduct(sampleProductById(3), input)!;
    assert.equal(row.option.interestType, 'M');
  });
  test('가입 한도를 넘으면 표시하고 한도까지만 계산한다', () => {
    const over = evaluateProduct(sampleProductById(1), { ...input, amount: 2_000_000 })!;
    const atLimit = evaluateProduct(sampleProductById(1), { ...input, amount: 1_000_000 })!;
    assert.equal(over.overLimit, true);
    assert.equal(over.appliedAmount, 1_000_000);
    assert.equal(over.result.total, atLimit.result.total);
    const normal = evaluateProduct(sampleProductById(1), input)!;
    assert.equal(normal.overLimit, false);
    assert.equal(normal.appliedAmount, input.amount);
  });
});

describe('buildComparison (세후 실수령액 순 정렬)', () => {
  test('기본금리 기준: 기간이 맞는 적금만, 수령액 많은 순', () => {
    const rows = buildComparison(sampleProducts(), input);
    // 12개월 적금: A(3.0) B(3.0) C(2.8 월복리) D(2.9). 정책상품(60개월)·예금 제외
    assert.deepEqual(
      rows.map((r) => r.product.id),
      [1, 2, 4, 3],
    );
    assert.deepEqual(
      rows.map((r) => r.rank),
      [1, 2, 3, 4],
    );
    assert.equal(rows[0]!.gapFromTop, 0);
    assert.ok(rows.every((r, i) => i === 0 || r.result.total <= rows[i - 1]!.result.total));
    // 월 30만 × 12개월 × 3.0% 단리: 이자 58,500 − 세금 9,009 → 원금 360만 + 49,491
    assert.equal(rows[0]!.result.total, 3_649_491);
  });

  test('우대조건을 고르면 순위가 바뀐다', () => {
    const rows = buildComparison(sampleProducts(), input, { 2: [3] }); // B: 첫 거래 +0.4%p
    assert.equal(rows[0]!.product.id, 2);
    assert.equal(rows[0]!.appliedRate, 3.4);
    assert.ok(rows[1]!.gapFromTop > 0);
  });

  test('은행 필터와 예금 계산', () => {
    const rows = buildComparison(sampleProducts(), {
      ...input,
      productType: 'deposit',
      amount: 10_000_000,
      bank: 'A은행',
    });
    assert.deepEqual(
      rows.map((r) => r.product.id),
      [5],
    );
    assert.equal(rows[0]!.result.principal, 10_000_000);
  });

  test('비과세를 고르면 세금이 0원', () => {
    const [row] = buildComparison(sampleProducts(), { ...input, taxType: 'taxFree' });
    assert.equal(row!.result.tax, 0);
  });

  test('조건에 맞는 상품이 없으면 빈 목록', () => {
    assert.deepEqual(buildComparison([], input), []);
  });
});

describe('URL 쿼리 ↔ 입력', () => {
  test('올바른 쿼리를 읽고, 다시 쿼리로 만들면 같다', () => {
    const custom: CompareInput = {
      productType: 'deposit',
      amount: 5_000_000,
      months: 6,
      taxType: 'preferential',
      bank: 'A은행',
      keyword: '정기',
    };
    assert.deepEqual(parseCompareInput(toSearchParams(custom)), custom);
  });
  test('잘못된 값은 기본값으로 되돌린다', () => {
    const parsed = parseCompareInput(new URLSearchParams('type=loan&amount=-5&months=1.5&tax=foo'));
    assert.deepEqual(parsed, DEFAULT_INPUT);
  });
});

describe('선택 토글', () => {
  test('우대조건 체크/해제', () => {
    const once = toggleCondition({}, 1, 10);
    assert.deepEqual(once, { 1: [10] });
    assert.deepEqual(toggleCondition(once, 1, 10), { 1: [] });
  });
  test('비교함은 최대 3개까지', () => {
    assert.deepEqual(toggleCompare([1, 2, 3], 4), [1, 2, 3]);
    assert.deepEqual(toggleCompare([1, 2, 3], 2), [1, 3]);
    assert.deepEqual(toggleCompare([1], 2), [1, 2]);
  });
});

describe('샘플 데이터 (서버 없이 시연)', () => {
  test('서버와 같은 필터 규칙', () => {
    assert.equal(sampleProducts().length, 7);
    assert.deepEqual(
      sampleProducts({ type: 'deposit' }).map((p) => p.id),
      [5, 6],
    );
    assert.deepEqual(
      sampleProducts({ term: 60 }).map((p) => p.id),
      [7],
    );
    // 한국어 정렬은 한글이 영문보다 앞 (서버 listBanks와 같은 규칙)
    assert.deepEqual(sampleBanks(), ['정책상품', 'A은행', 'B저축은행', 'C은행', 'D은행']);
    assert.throws(() => sampleProductById(99), /찾을 수 없습니다/);
  });
});
