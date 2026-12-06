import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { needsWork } from '../src/lib/adminProducts.ts';
import { isAdminProduct } from '../src/services/validation.ts';

const cond = [{ id: 1, label: '급여이체', rate: 0.3 }];

describe('관리자 상품 목록: 정리 필요한 상품', () => {
  test('원문이 있고 우대조건이 없으면 정리 필요, AI가 "나눌 조건 없음"으로 끝냈거나 원문이 없으면 제외', () => {
    assert.equal(needsWork({ conditions: [], hasConditionText: true, aiStatus: null }), true);
    assert.equal(needsWork({ conditions: [], hasConditionText: true, aiStatus: 'review' }), true);
    assert.equal(needsWork({ conditions: [], hasConditionText: true, aiStatus: 'empty' }), false);
    assert.equal(needsWork({ conditions: [], hasConditionText: false, aiStatus: null }), false);
    assert.equal(needsWork({ conditions: cond, hasConditionText: true, aiStatus: 'saved' }), false);
  });

  test('서버 응답 형식 검사: AI 상태와 원문 유무가 있어야 한다', () => {
    const product = {
      id: 1,
      productType: 'deposit',
      source: 'fss',
      bankName: 'A',
      productName: 'B',
      joinWay: [],
      joinMember: '',
      joinDeny: '1',
      specialCondition: '',
      maturityInterest: '',
      etcNote: '',
      maxLimit: null,
      disclosureMonth: '202611',
      syncedAt: null,
      isPublished: true,
      options: [],
      conditions: [],
    };
    assert.equal(isAdminProduct({ ...product, aiStatus: null, hasConditionText: false }), true);
    assert.equal(isAdminProduct({ ...product, aiStatus: 'done', hasConditionText: false }), false);
    assert.equal(isAdminProduct(product), false);
  });
});
