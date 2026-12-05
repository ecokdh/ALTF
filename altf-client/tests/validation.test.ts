import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  arrayOf,
  expectData,
  isAppUser,
  isMyProduct,
  isPopularProduct,
  isProduct,
  isProductRequest,
} from '../src/services/validation.ts';
import { sampleProducts } from '../src/data/sampleProducts.ts';

const myProduct = {
  id: 1,
  productId: 1,
  productType: 'savings',
  bankName: 'A은행',
  productName: 'A 적금',
  amount: 300000,
  appliedRate: 3.3,
  months: 12,
  interestType: 'S',
  taxType: 'normal',
  startDate: '2026-06-01',
  maturityDate: '2027-06-01',
  memo: '',
  createdAt: '2026-06-01',
};

describe('서버 응답 형식 검사 (타입 가드)', () => {
  test('샘플 상품 7개는 모두 올바른 상품 형식', () => {
    assert.ok(arrayOf(isProduct)(sampleProducts()));
  });

  test('금리가 문자열로 오면 거부한다 (계산이 틀어지지 않게)', () => {
    const [product] = sampleProducts();
    const broken = { ...product, options: [{ ...product!.options[0], maxRate: '3.5' }] };
    assert.equal(isProduct(broken), false);
    assert.equal(isProduct(null), false);
  });

  test('인기 상품은 담은 사람 수가 필요하다', () => {
    const [product] = sampleProducts();
    assert.ok(isPopularProduct({ ...product, holders: 3 }));
    assert.equal(isPopularProduct(product), false);
  });

  test('내 상품·제보·사용자 형식', () => {
    assert.ok(isMyProduct(myProduct));
    assert.equal(isMyProduct({ ...myProduct, startDate: '2026/06/01' }), false);
    assert.equal(isMyProduct({ ...myProduct, amount: 0 }), false);
    assert.ok(
      isProductRequest({
        id: 1,
        kind: 'new',
        productId: null,
        productType: 'deposit',
        bankName: 'E',
        productName: 'E',
        saveTerm: 12,
        rate: 3.5,
        content: 'x',
        status: 'pending',
        adminNote: '',
      }),
    );
    assert.equal(isProductRequest({ id: 1, kind: 'spam' }), false);
    assert.ok(isAppUser({ id: 'u', name: '홍길동', email: '', userType: 'admin', isActive: true }));
    assert.equal(isAppUser({ id: 'u', name: '홍길동', email: '', userType: 'owner', isActive: true }), false);
  });

  test('expectData는 { data } 본문만 통과시킨다', () => {
    assert.deepEqual(expectData({ data: [] }, arrayOf(isProduct)), { data: [] });
    assert.throws(() => expectData({ data: [{ id: 'x' }] }, arrayOf(isProduct)), /응답 형식/);
    assert.throws(() => expectData('<html>', arrayOf(isProduct)), /응답 형식/);
  });
});

describe('관심 상품 (브라우저 저장)', async () => {
  const { isFavoriteIds } = await import('../src/services/validation.ts');
  const { toggleFavorite } = await import('../src/services/favoriteStore.ts');
  test('저장 형식 검사와 토글', () => {
    assert.ok(isFavoriteIds([1, 2]));
    assert.equal(isFavoriteIds([1, '2']), false);
    assert.equal(isFavoriteIds({}), false);
    assert.deepEqual(toggleFavorite([1], 2), [1, 2]);
    assert.deepEqual(toggleFavorite([1, 2], 1), [2]);
  });
});
