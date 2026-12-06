/**
 * 서버 응답 실행 시간 검사 (5주차 validation.ts 방식)
 * TypeScript 타입은 컴파일 때만 검사하므로, 서버·저장소에서 들어온 JSON이 실제로 그 모양인지
 * 화면에 쓰기 전에 한 번 더 확인합니다. 형식이 다르면 잘못된 금액을 보여 주는 대신 오류를 냅니다.
 */
import type { AppUser } from '../types/auth';
import type { AdminProduct, FssSource, MyProduct, PopularProduct, Product, ProductRequest } from '../types';

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNumOrNull = (v: unknown) => v === null || isNum(v);
const isDate = (v: unknown) => isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isProductType = (v: unknown) => v === 'deposit' || v === 'savings';
const isInterestType = (v: unknown) => v === 'S' || v === 'M';
const isTaxType = (v: unknown) => v === 'normal' || v === 'preferential' || v === 'taxFree';

export function isProduct(value: unknown): value is Product {
  return (
    isRecord(value) &&
    isNum(value.id) &&
    isProductType(value.productType) &&
    (value.source === 'fss' || value.source === 'manual') &&
    isStr(value.bankName) &&
    isStr(value.productName) &&
    Array.isArray(value.joinWay) &&
    value.joinWay.every(isStr) &&
    (value.maxLimit === null || isNum(value.maxLimit)) &&
    Array.isArray(value.options) &&
    value.options.every(
      (o: unknown) =>
        isRecord(o) &&
        isNum(o.saveTerm) &&
        isInterestType(o.interestType) &&
        (o.reserveType === '' || o.reserveType === 'S' || o.reserveType === 'F') &&
        isNumOrNull(o.baseRate) &&
        isNum(o.maxRate),
    ) &&
    Array.isArray(value.conditions) &&
    value.conditions.every((c: unknown) => isRecord(c) && isNum(c.id) && isStr(c.label) && isNum(c.rate))
  );
}

export function isFssSource(value: unknown): value is FssSource {
  return (
    isRecord(value) &&
    (value.status === 'live' ||
      value.status === 'stale' ||
      value.status === 'unavailable' ||
      value.status === 'disabled') &&
    (value.fetchedAt === null || isStr(value.fetchedAt)) &&
    (value.disclosureMonth === null || isStr(value.disclosureMonth)) &&
    isNum(value.productCount) &&
    isStr(value.attribution)
  );
}

export function isPopularProduct(value: unknown): value is PopularProduct {
  return isRecord(value) && isNum(value.holders) && isProduct(value);
}

export function isMyProduct(value: unknown): value is MyProduct {
  return (
    isRecord(value) &&
    isNum(value.id) &&
    isNumOrNull(value.productId) &&
    isProductType(value.productType) &&
    isStr(value.bankName) &&
    isStr(value.productName) &&
    isNum(value.amount) &&
    value.amount > 0 &&
    isNum(value.appliedRate) &&
    isNum(value.months) &&
    value.months > 0 &&
    isInterestType(value.interestType) &&
    isTaxType(value.taxType) &&
    isDate(value.startDate) &&
    isDate(value.maturityDate) &&
    isStr(value.memo)
  );
}

export function isAdminProduct(value: unknown): value is AdminProduct {
  return (
    isProduct(value) &&
    isRecord(value) &&
    (value.aiStatus === null ||
      value.aiStatus === 'saved' ||
      value.aiStatus === 'empty' ||
      value.aiStatus === 'review') &&
    typeof value.hasConditionText === 'boolean'
  );
}

export function isProductRequest(value: unknown): value is ProductRequest {
  return (
    isRecord(value) &&
    isNum(value.id) &&
    (value.kind === 'new' || value.kind === 'correction') &&
    isProductType(value.productType) &&
    isStr(value.bankName) &&
    isStr(value.productName) &&
    isNumOrNull(value.saveTerm) &&
    isNumOrNull(value.rate) &&
    isStr(value.content) &&
    isStr(value.adminNote) &&
    (value.status === 'pending' || value.status === 'approved' || value.status === 'rejected')
  );
}

export function isAppUser(value: unknown): value is AppUser {
  return (
    isRecord(value) &&
    isStr(value.id) &&
    isStr(value.name) &&
    isStr(value.email) &&
    (value.userType === 'user' || value.userType === 'admin') &&
    typeof value.isActive === 'boolean'
  );
}

/** 응답 본문 { data } 의 data가 검사 함수를 통과하면 그대로, 아니면 오류 */
export function expectData<T>(body: unknown, guard: (value: unknown) => value is T): { data: T } {
  if (!isRecord(body) || !guard(body.data)) {
    throw new Error('서버 응답 형식이 올바르지 않습니다. 잠시 후 다시 시도하세요.');
  }
  return { data: body.data };
}

export const arrayOf =
  <T>(guard: (value: unknown) => value is T) =>
  (value: unknown): value is T[] =>
    Array.isArray(value) && value.every(guard);

/** 브라우저에 저장한 관심 상품 id 목록 (양의 정수 배열) */
export function isFavoriteIds(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((id) => Number.isInteger(id) && id > 0);
}
