import { useEffect } from 'react';
import { trackEvent } from '../services/events';

/** 이용 지표: 방문을 기록합니다. (익명 번호만, 6시간에 한 번) 화면에는 아무것도 그리지 않습니다. */
export default function VisitTracker() {
  useEffect(() => {
    trackEvent('visit');
  }, []);
  return null;
}
