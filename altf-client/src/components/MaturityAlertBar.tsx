import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { FaBell, FaTimes } from 'react-icons/fa';
import { useAuth } from '../contexts/AuthContext';
import { myProductAPI } from '../services/myProductApi';
import { dDayLabel, expectedPayout, maturityAlerts, todayString } from '../lib/dashboard';
import { formatWon } from '../lib/interest';
import { colors } from '../styles/theme';

const Bar = styled.div`
  background: #fff8e6;
  border-bottom: 1px solid #ffe2a8;
  color: #8a5a00;
  font-size: 0.92rem;

  .inner {
    max-width: 1200px;
    margin: 0 auto;
    padding: 0.6rem 1rem;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }

  strong {
    color: ${colors.text};
  }

  a {
    font-weight: 700;
    color: #8a5a00;
    text-decoration: underline;
  }

  button {
    margin-left: auto;
    border: none;
    background: none;
    color: #8a5a00;
    font-size: 0.85rem;
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }
`;

const DISMISS_KEY = 'altf:alertDismissedOn';
const readDismissed = () => {
  try {
    return localStorage.getItem(DISMISS_KEY);
  } catch {
    return null;
  }
};

/** 만기 알림 (원페이저 P2): 로그인하면 30일 안에 만기인 내 상품을 화면 위쪽에 알려 줍니다. */
export default function MaturityAlertBar() {
  const { isAuthenticated } = useAuth();
  const today = todayString();
  const [dismissedOn, setDismissedOn] = useState(readDismissed);
  // 내 상품 화면과 같은 캐시를 씁니다. (따로 요청을 늘리지 않음)
  const { data } = useQuery({
    queryKey: ['my-products'],
    queryFn: myProductAPI.list,
    enabled: isAuthenticated,
  });

  if (!isAuthenticated || dismissedOn === today) return null;
  const alerts = maturityAlerts(data?.data ?? [], today);
  if (alerts.length === 0) return null;
  const [first, ...rest] = alerts;

  return (
    <Bar role="status" aria-label="만기 알림">
      <div className="inner">
        <FaBell aria-hidden />
        <span>
          <strong>{first!.item.productName}</strong>{' '}
          {first!.daysLeft > 0 ? `만기 ${dDayLabel(first!.daysLeft)}` : dDayLabel(first!.daysLeft)} · 예상{' '}
          {formatWon(expectedPayout(first!.item).total)}
          {rest.length > 0 && ` 외 ${rest.length}건`}
        </span>
        <Link to="/my">내 상품 보기</Link>
        <button
          type="button"
          onClick={() => {
            setDismissedOn(today);
            try {
              localStorage.setItem(DISMISS_KEY, today);
            } catch {
              // 저장하지 못하면 이번 화면에서만 닫습니다.
            }
          }}
        >
          <FaTimes aria-hidden /> 오늘 그만 보기
        </button>
      </div>
    </Bar>
  );
}
