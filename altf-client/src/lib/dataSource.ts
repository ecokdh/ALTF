import type { FssSource } from '../types';

/** 금감원 오픈 API 이용약관 제9조 ④: 화면에 표시해야 하는 출처 문구 */
export const FSS_ATTRIBUTION = '금융상품통합비교공시시스템(금융감독원) 금융회사 상품정보';

const monthLabel = (month: string | null) =>
  month && /^\d{6}$/.test(month) ? `${month.slice(0, 4)}년 ${Number(month.slice(4))}월 공시` : '';

const timeLabel = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('ko-KR', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

/** 상태별 안내 문구 (순수 함수, 테스트용으로 분리) */
export function sourceNote(source: FssSource | null | undefined): { text: string; warning: boolean } {
  if (!source) return { text: '서버 없이 실행 중이라 샘플 상품만 보여 줍니다.', warning: true };
  const parts = [
    monthLabel(source.disclosureMonth),
    timeLabel(source.fetchedAt) && `${timeLabel(source.fetchedAt)} 조회`,
  ]
    .filter(Boolean)
    .join(' · ');
  switch (source.status) {
    case 'live':
      return { text: parts, warning: false };
    case 'stale':
      return { text: `금감원 연결이 잠시 끊겨 직전 정보를 보여 줍니다 (${parts})`, warning: true };
    case 'unavailable':
      return {
        text: '지금은 금감원 공시 정보를 불러오지 못해 직접 등록한 상품만 보여 줍니다.',
        warning: true,
      };
    case 'disabled':
      return { text: '서버에 금감원 인증키가 없어 직접 등록한 상품만 보여 줍니다.', warning: true };
  }
}
