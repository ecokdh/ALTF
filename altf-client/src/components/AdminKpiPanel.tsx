import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { ClipLoader } from 'react-spinners';
import { FaArrowDown, FaCheck } from 'react-icons/fa';
import { adminAPI, type Kpi } from '../services/adminApi';
import { messageOf } from '../utils/errorMessage';
import { colors } from '../styles/theme';

const Section = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.25rem;

  h2 {
    font-size: 1.1rem;
  }

  p.help {
    color: ${colors.subText};
    font-size: 0.88rem;
    margin: 0.25rem 0 1rem;
  }

  select {
    width: auto;
  }
`;

const Tiles = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.75rem;
  margin-bottom: 1rem;

  @media (max-width: 760px) {
    grid-template-columns: 1fr;
  }
`;

const Tile = styled.article`
  border: 1px solid ${colors.border};
  border-radius: 14px;
  padding: 1rem;
  display: grid;
  gap: 0.4rem;

  .label {
    color: ${colors.subText};
    font-size: 0.88rem;
  }

  .value {
    font-size: 1.8rem;
    font-weight: 600;
    color: ${colors.text};
    line-height: 1.1;
  }

  .detail {
    color: ${colors.subText};
    font-size: 0.82rem;
  }
`;

/** 목표 대비 막대: 채움은 파란색, 빈 칸은 같은 계열의 연한 파란색, 목표 위치에 세로선 */
const Meter = styled.div`
  position: relative;
  height: 8px;
  border-radius: 4px;
  background: ${colors.primaryLight};

  .fill {
    height: 100%;
    border-radius: 4px;
    background: ${colors.primary};
  }

  .target {
    position: absolute;
    top: -3px;
    width: 2px;
    height: 14px;
    background: ${colors.text};
    border-radius: 1px;
  }
`;

const Status = styled.span<{ $ok: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  width: fit-content;
  font-size: 0.8rem;
  font-weight: 700;
  padding: 0.1rem 0.5rem;
  border-radius: 6px;
  background: ${(p) => (p.$ok ? '#E5F8EF' : '#FFEEEE')};
  color: ${(p) => (p.$ok ? '#027A4A' : '#C7303D')};
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;

  th,
  td {
    text-align: left;
    padding: 0.45rem 0.4rem;
    border-bottom: 1px solid ${colors.border};
  }

  td:last-child,
  th:last-child {
    text-align: right;
  }

  th {
    color: ${colors.subText};
    font-weight: 600;
  }
`;

const fmtRate = (value: number | null) => (value === null ? '–' : `${value.toFixed(1)}%`);

function KpiTile({
  label,
  value,
  target,
  detail,
}: {
  label: string;
  value: number | null;
  target: number;
  detail: string;
}) {
  const ok = value !== null && value >= target;
  return (
    <Tile aria-label={`${label} ${fmtRate(value)}, 목표 ${target}%`}>
      <span className="label">{label}</span>
      <span className="value">{fmtRate(value)}</span>
      <Meter aria-hidden>
        <div className="fill" style={{ width: `${Math.min(100, value ?? 0)}%` }} />
        <div className="target" style={{ left: `calc(${target}% - 1px)` }} />
      </Meter>
      <span className="detail">
        목표 {target}% · {detail}
      </span>
      {value !== null && (
        <Status $ok={ok}>
          {ok ? <FaCheck aria-hidden /> : <FaArrowDown aria-hidden />}
          {ok ? '목표 달성' : `목표까지 ${(target - value).toFixed(1)}%p`}
        </Status>
      )}
    </Tile>
  );
}

/** 이용 지표 (원페이저 07 KPI): 비교 실행률 40% · 상품 등록률 50% · 주간 재방문 30% */
export default function AdminKpiPanel() {
  const [days, setDays] = useState(7);
  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-kpi', days],
    queryFn: () => adminAPI.getKpi(days),
    staleTime: 0,
  });
  const kpi: Kpi | undefined = data?.data;

  return (
    <Section aria-labelledby="kpi-title">
      <h2 id="kpi-title">이용 지표</h2>
      <p className="help">
        개인정보 없이 브라우저마다 만든 익명 번호로 셉니다. 비교 실행·상품 등록은 같은 사람이 여러 번 해도
        1명입니다.
      </p>
      <label htmlFor="kpi-days" style={{ display: 'inline', marginRight: '0.5rem' }}>
        기간
      </label>
      <select id="kpi-days" value={days} onChange={(e) => setDays(Number(e.target.value))}>
        <option value={7}>최근 7일 (주간)</option>
        <option value={30}>최근 30일</option>
      </select>

      {isLoading ? (
        <div className="loading">
          <ClipLoader color={colors.primary} size={32} />
        </div>
      ) : error || !kpi ? (
        <p className="error" role="alert">
          지표를 불러오지 못했습니다: {messageOf(error)}
        </p>
      ) : (
        <>
          <Tiles style={{ marginTop: '1rem' }}>
            <KpiTile
              label="비교 실행률"
              value={kpi.rates.compareRate}
              target={kpi.targets.compareRate}
              detail={`방문자 ${kpi.counts.visitors}명 중 ${kpi.counts.compareVisitors}명`}
            />
            <KpiTile
              label="상품 등록률"
              value={kpi.rates.registerRate}
              target={kpi.targets.registerRate}
              detail={`비교한 ${kpi.counts.compareVisitors}명 중 ${kpi.counts.registerVisitors}명`}
            />
            <KpiTile
              label={days === 7 ? '주간 재방문율' : '재방문율'}
              value={kpi.rates.returnRate}
              target={kpi.targets.returnRate}
              detail={`지난 기간 ${kpi.counts.previousVisitors}명 중 ${kpi.counts.returningVisitors}명`}
            />
          </Tiles>
          <Table>
            <caption
              style={{ textAlign: 'left', color: colors.subText, fontSize: '0.85rem', padding: '0.25rem 0' }}
            >
              집계 기준 (최근 {kpi.days}일)
            </caption>
            <thead>
              <tr>
                <th scope="col">항목</th>
                <th scope="col">명</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>이번 기간 방문자</td>
                <td>{kpi.counts.visitors}</td>
              </tr>
              <tr>
                <td>비교를 실행한 방문자</td>
                <td>{kpi.counts.compareVisitors}</td>
              </tr>
              <tr>
                <td>비교 후 내 상품을 등록한 방문자</td>
                <td>{kpi.counts.registerVisitors}</td>
              </tr>
              <tr>
                <td>지난 기간 방문자</td>
                <td>{kpi.counts.previousVisitors}</td>
              </tr>
              <tr>
                <td>그중 이번 기간에도 방문</td>
                <td>{kpi.counts.returningVisitors}</td>
              </tr>
            </tbody>
          </Table>
        </>
      )}
    </Section>
  );
}
