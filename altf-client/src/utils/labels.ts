import type { RequestKind } from '../types';

// 화면 여러 곳에서 함께 쓰는 표시용 이름
export const KIND_LABELS: Record<RequestKind, string> = { new: '새 상품', correction: '정정 요청' };
