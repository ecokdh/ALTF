import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { FSS_ATTRIBUTION, sourceNote } from '../src/lib/dataSource.ts';

const base = {
  status: 'live' as const,
  fetchedAt: '2026-12-06T01:05:00.000Z',
  disclosureMonth: '202611',
  productCount: 774,
  attribution: FSS_ATTRIBUTION,
};

describe('출처 표시 (금감원 오픈 API 약관 제9조 ④)', () => {
  test('출처 문구는 약관에 적힌 그대로', () => {
    assert.equal(FSS_ATTRIBUTION, '금융상품통합비교공시시스템(금융감독원) 금융회사 상품정보');
  });
  test('정상: 공시월과 조회 시각', () => {
    const note = sourceNote(base);
    assert.equal(note.warning, false);
    assert.match(note.text, /^2026년 11월 공시 · .+ 조회$/);
  });
  test('직전 정보·불러오기 실패·인증키 없음·서버 없음은 경고로 알린다', () => {
    assert.match(sourceNote({ ...base, status: 'stale' }).text, /직전 정보/);
    assert.equal(sourceNote({ ...base, status: 'unavailable' }).warning, true);
    assert.match(sourceNote({ ...base, status: 'disabled' }).text, /인증키/);
    assert.equal(sourceNote(null).warning, true);
  });
});
