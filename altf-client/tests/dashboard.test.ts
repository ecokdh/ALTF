import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addMonths,
  daysBetween,
  dDayLabel,
  expectedPayout,
  maturityStatus,
  parseRegisterPrefill,
  registerHref,
  sortForDashboard,
  summarize,
  todayString,
} from '../src/lib/dashboard.ts';
import type { MyProduct } from '../src/types/index.ts';

const item = (overrides: Partial<MyProduct> = {}): MyProduct => ({
  id: 1,
  productId: 1,
  productType: 'savings',
  bankName: 'A은행',
  productName: 'A 스마트 적금',
  amount: 300_000,
  appliedRate: 3.0,
  months: 12,
  interestType: 'S',
  taxType: 'normal',
  startDate: '2026-06-01',
  maturityDate: '2027-06-01',
  memo: '',
  createdAt: '2026-06-01',
  ...overrides,
});

describe('날짜 계산', () => {
  test('만기일은 서버와 같은 규칙 (말일 보정, 윤년)', () => {
    assert.equal(addMonths('2026-01-15', 12), '2027-01-15');
    assert.equal(addMonths('2026-11-30', 3), '2027-02-28');
    assert.equal(addMonths('2027-11-30', 3), '2028-02-29');
  });
  test('일수 차이와 오늘 날짜', () => {
    assert.equal(daysBetween('2026-12-31', '2027-01-01'), 1);
    assert.equal(daysBetween('2027-01-01', '2026-12-31'), -1);
    assert.match(todayString(), /^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('만기 진행 상태', () => {
  test('가입 중: 진행률과 남은 일수', () => {
    const status = maturityStatus(item(), '2026-12-01');
    assert.equal(status.daysLeft, 182);
    assert.ok(Math.abs(status.progress - 183 / 365) < 1e-9);
    assert.equal(status.matured, false);
  });
  test('만기 당일·지남, 가입 전', () => {
    assert.equal(maturityStatus(item(), '2027-06-01').matured, true);
    assert.equal(maturityStatus(item(), '2027-07-01').progress, 1);
    const before = maturityStatus(item(), '2026-05-01');
    assert.equal(before.upcoming, true);
    assert.equal(before.progress, 0);
  });
  test('D-day 표시', () => {
    assert.equal(dDayLabel(30), 'D-30');
    assert.equal(dDayLabel(0), 'D-Day');
    assert.equal(dDayLabel(-3), '만기 3일 지남');
  });
});

describe('요약과 정렬', () => {
  const items = [
    item({ id: 1, maturityDate: '2027-06-01' }),
    item({
      id: 2,
      productType: 'deposit',
      amount: 10_000_000,
      appliedRate: 3.5,
      maturityDate: '2027-01-10',
      startDate: '2026-07-10',
      months: 6,
    }),
    item({ id: 3, startDate: '2025-01-01', maturityDate: '2026-01-01' }), // 이미 만기
  ];

  test('예상 수령액은 비교 화면과 같은 계산 모듈을 쓴다', () => {
    assert.equal(expectedPayout(items[0]!).total, 3_649_491);
  });

  test('총액과 다음 만기', () => {
    const summary = summarize(items, '2026-12-01');
    assert.equal(summary.count, 3);
    assert.equal(summary.activeCount, 2);
    assert.equal(summary.next?.id, 2);
    assert.equal(summary.next?.daysLeft, 40);
    assert.equal(summary.totalAtMaturity, summary.totalPrincipal + summary.totalNetInterest);
    assert.equal(summary.totalPrincipal, 3_600_000 * 2 + 10_000_000);
  });

  test('만기 가까운 순, 만기 지난 상품은 뒤로', () => {
    assert.deepEqual(
      sortForDashboard(items, '2026-12-01').map((i) => i.id),
      [2, 1, 3],
    );
  });

  test('빈 목록', () => {
    assert.deepEqual(summarize([], '2026-12-01'), {
      count: 0,
      activeCount: 0,
      totalPrincipal: 0,
      totalNetInterest: 0,
      totalAtMaturity: 0,
      next: null,
    });
  });
});

describe('비교 화면 → 내 상품 등록 연결', () => {
  test('링크로 넘긴 값을 그대로 폼 초기값으로 읽는다', () => {
    const href = registerHref({
      productId: 2,
      appliedRate: 3.4,
      interestType: 'S',
      input: { amount: 300_000, months: 12, taxType: 'normal' },
    });
    const params = new URLSearchParams(href.split('?')[1]);
    assert.deepEqual(parseRegisterPrefill(params), {
      productId: 2,
      amount: 300_000,
      months: 12,
      appliedRate: 3.4,
      interestType: 'S',
      taxType: 'normal',
    });
  });
  test('잘못된 값은 버린다', () => {
    assert.deepEqual(
      parseRegisterPrefill(
        new URLSearchParams('productId=-1&amount=abc&months=500&rate=&interest=X&tax=foo'),
      ),
      {},
    );
  });
});

describe('만기 알림', async () => {
  const { maturityAlerts } = await import('../src/lib/dashboard.ts');
  const make = (id: number, maturityDate: string) => ({ ...item({ id }), maturityDate });
  test('30일 안에 만기이거나 최근 7일 안에 지난 상품만, 가까운 순', () => {
    const alerts = maturityAlerts(
      [
        make(1, '2026-12-31'),
        make(2, '2027-01-02'),
        make(3, '2027-03-01'),
        make(4, '2026-11-28'),
        make(5, '2026-11-01'),
      ],
      '2026-12-03',
    );
    assert.deepEqual(
      alerts.map((a) => [a.item.id, a.daysLeft]),
      [
        [4, -5],
        [1, 28],
        [2, 30],
      ],
    );
  });
  test('알릴 상품이 없으면 빈 목록', () => {
    assert.deepEqual(maturityAlerts([make(1, '2027-06-01')], '2026-12-03'), []);
  });
});
