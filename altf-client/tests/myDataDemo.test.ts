import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { addMonths } from '../src/lib/dashboard.ts';
import { DEMO_MEMO, demoAccounts, demoKey } from '../src/lib/myDataDemo.ts';

describe('마이데이터 시연 (가상 계좌)', () => {
  const today = '2026-12-06';

  test('고른 기관의 가상 계좌만, 가상 은행 이름과 시연 메모로 만든다', () => {
    const all = demoAccounts(['a', 'b', 'c'], today);
    assert.equal(all.length, 4);
    assert.ok(
      all.every((a) => a.bankName.endsWith('(시연)') && a.memo === DEMO_MEMO && a.productId === null),
    );
    assert.deepEqual(
      demoAccounts(['b'], today).map((a) => a.productName),
      ['시연 자유적금'],
    );
    assert.deepEqual(demoAccounts([], today), []);
  });

  test('가입일은 오늘 이전이고, A은행 정기예금은 20일 뒤 만기라 만기 알림을 보여 줄 수 있다', () => {
    const all = demoAccounts(['a', 'b', 'c'], today);
    assert.ok(all.every((a) => a.startDate <= today));
    const deposit = all.find((a) => a.productName === '시연 정기예금')!;
    assert.equal(addMonths(deposit.startDate, deposit.months), '2026-12-26');
  });

  test('이미 등록한 계좌는 같은 은행·상품명·가입일로 알아본다', () => {
    const [first] = demoAccounts(['a'], today);
    assert.equal(demoKey(first!), `A은행(시연)|시연 정기예금|${first!.startDate}`);
  });
});
