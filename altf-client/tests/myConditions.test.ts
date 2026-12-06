import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { applyMyConditions, cleanMyConditionTypes, conditionTypesOf } from '../src/lib/myConditions.ts';
import { buildComparison, DEFAULT_INPUT, matchesKeyword, parseCompareInput } from '../src/lib/compare.ts';
import { sampleProducts } from '../src/data/sampleProducts.ts';

describe('"내 조건" 종류 찾기', () => {
  test('은행마다 다른 이름도 같은 종류로 묶는다', () => {
    assert.deepEqual(conditionTypesOf('급여이체 실적'), ['salary']);
    assert.deepEqual(conditionTypesOf('급여 이체 우대'), ['salary']);
    assert.deepEqual(conditionTypesOf('첫 거래 고객'), ['newCustomer']);
    assert.deepEqual(conditionTypesOf('카드 결제 실적'), ['card']);
    assert.deepEqual(conditionTypesOf('자동이체 등록'), ['autoTransfer']);
    assert.deepEqual(conditionTypesOf('알 수 없는 조건'), []);
    // 늘어난 종류와 보강한 낱말
    assert.deepEqual(conditionTypesOf('연금 수령 계좌 지정'), ['salary']);
    assert.deepEqual(conditionTypesOf('첫가입'), ['newCustomer']);
    assert.deepEqual(conditionTypesOf('만19~34세 MZ고객'), ['youth']);
    assert.deepEqual(conditionTypesOf('아파트 관리비 납부'), ['autoTransfer']);
    assert.deepEqual(conditionTypesOf('1천만원 이상 1년이상'), ['amount']);
    assert.deepEqual(conditionTypesOf('월부금 50만원 이상'), ['amount']);
    assert.deepEqual(conditionTypesOf('만기 후 12개월 이상 재예치'), ['keep']);
    assert.deepEqual(conditionTypesOf('18세 이하 자녀 2명 이상'), ['family']);
    assert.deepEqual(conditionTypesOf('개인정보 수집이용동의'), ['marketing']);
    // 카드 결제 금액은 가입금액이 아님
    assert.deepEqual(conditionTypesOf('카드 결제 10만원 이상'), ['card']);
  });
});

describe('"내 조건" 일괄 적용 (원페이저 화면: 급여이체 + 첫 거래 → 적용)', () => {
  const products = sampleProducts({ type: 'savings' });

  test('고른 종류의 조건만 모든 상품에 체크한다', () => {
    const { selection, matchedProducts } = applyMyConditions(products, ['salary', 'newCustomer']);
    assert.deepEqual(selection[1], [1]); // A: 급여이체만 (카드 실적 제외)
    assert.deepEqual(selection[2], [3]); // B: 첫 거래 고객
    assert.deepEqual(selection[3], []); // C: 해당 없음
    assert.deepEqual(selection[7], [8]); // 청년: 급여이체
    assert.equal(matchedProducts, 3);
  });

  test('적용하면 금리와 순위가 바뀐다', () => {
    const { selection } = applyMyConditions(products, ['salary', 'newCustomer']);
    const rows = buildComparison(products, DEFAULT_INPUT, selection);
    assert.deepEqual(
      rows.map((r) => [r.product.id, r.appliedRate]),
      [
        [2, 3.4],
        [1, 3.3],
        [4, 2.9],
        [3, 2.8],
      ],
    );
  });

  test('다시 적용하면 해당하지 않는 체크는 풀린다', () => {
    const first = applyMyConditions(products, ['card']).selection;
    assert.deepEqual(first[1], [2]);
    assert.deepEqual(applyMyConditions(products, [], first).selection[1], []);
  });

  test('저장된 값은 아는 종류만 남긴다', () => {
    assert.deepEqual(cleanMyConditionTypes(['salary', 'hack', 1]), ['salary']);
    assert.deepEqual(cleanMyConditionTypes('salary'), []);
  });
});

describe('상품 검색', () => {
  test('상품명·은행명에서 띄어쓰기·대소문자 없이 찾는다', () => {
    assert.ok(matchesKeyword({ productName: '청년 우대적금 (예시)', bankName: '정책상품' }, '청년우대'));
    assert.ok(matchesKeyword({ productName: 'B 정기적금', bankName: 'B저축은행' }, '저축 은행'));
    assert.equal(matchesKeyword({ productName: 'A 스마트 적금', bankName: 'A은행' }, '청년'), false);
    assert.ok(matchesKeyword({ productName: 'x', bankName: 'y' }, ''));
  });

  test('검색어는 주소의 q로 저장되고 비교 목록을 거른다', () => {
    const input = parseCompareInput(new URLSearchParams('q= 저축 '));
    assert.equal(input.keyword, '저축');
    assert.deepEqual(
      buildComparison(sampleProducts(), input).map((r) => r.product.id),
      [2],
    );
  });
});
