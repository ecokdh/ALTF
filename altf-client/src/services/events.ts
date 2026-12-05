import { hasApiServer, publicApi } from './http';

/**
 * 이용 지표(KPI) 이벤트 기록 — 원페이저 07 "비교 실행률·상품 등록률·주간 재방문"
 * 개인정보 없이 브라우저마다 무작위로 만든 익명 번호(visitorId)와 이벤트 종류만 보냅니다.
 * 기록에 실패해도 화면 사용에는 영향이 없도록 오류를 무시합니다.
 */
export type EventType = 'visit' | 'compare_run' | 'product_register';

const VISITOR_KEY = 'altf:visitorId';
const LAST_SENT_KEY = 'altf:eventLastSent';
// 같은 이벤트를 너무 자주 보내지 않도록 최소 간격을 둡니다. (지표는 "몇 명"을 세므로 충분)
const MIN_INTERVAL: Record<EventType, number> = {
  visit: 6 * 60 * 60 * 1000,
  compare_run: 10 * 60 * 1000,
  product_register: 0,
};

function visitorId(): string {
  try {
    const saved = localStorage.getItem(VISITOR_KEY);
    if (saved && /^[0-9a-f-]{36}$/i.test(saved)) return saved;
    const created = crypto.randomUUID();
    localStorage.setItem(VISITOR_KEY, created);
    return created;
  } catch {
    // 저장소를 쓸 수 없으면 이번 화면에서만 쓰는 번호를 만듭니다.
    return crypto.randomUUID();
  }
}

/** 마지막으로 보낸 시각을 보고 보낼지 정합니다. (순수 함수, 테스트용으로 분리) */
export function shouldSend(lastSentAt: number | undefined, now: number, minInterval: number): boolean {
  return lastSentAt === undefined || now - lastSentAt >= minInterval;
}

type LastSent = Partial<Record<EventType, number>>;
const readLastSent = (): LastSent => {
  try {
    return JSON.parse(localStorage.getItem(LAST_SENT_KEY) ?? '{}') as LastSent;
  } catch {
    return {};
  }
};

export function trackEvent(type: EventType): void {
  if (!hasApiServer) return;
  const now = Date.now();
  if (inFlight.has(type) || !shouldSend(readLastSent()[type], now, MIN_INTERVAL[type])) return;
  // 같은 이벤트를 보내는 중이면 겹쳐 보내지 않습니다. (개발 모드에서 화면이 두 번 그려지는 경우 등)
  inFlight.add(type);
  // 보낸 시각은 서버가 받았을 때만 기록합니다. (실패하면 다음 기회에 다시 보냄)
  void publicApi
    .post('/api/events', { type, visitorId: visitorId() })
    .then(() => {
      try {
        localStorage.setItem(LAST_SENT_KEY, JSON.stringify({ ...readLastSent(), [type]: now }));
      } catch {
        // 저장할 수 없으면 간격 확인 없이 다음에도 보냅니다.
      }
    })
    .catch(() => undefined)
    .finally(() => inFlight.delete(type));
}

const inFlight = new Set<EventType>();
