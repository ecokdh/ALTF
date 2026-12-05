import { useState } from 'react';
import { Link } from 'react-router-dom';
import styled from '@emotion/styled';
import { FaBullseye } from 'react-icons/fa';
import { requiredAmount } from '../lib/goal';
import { formatWon, type ProductType } from '../lib/interest';
import { colors } from '../styles/theme';

const Card = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.5rem;
  max-width: 560px;
  margin: 0 auto 2.5rem;

  h2 {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.25rem;

    svg {
      color: ${colors.primary};
    }
  }

  > p {
    color: ${colors.subText};
    font-size: 0.9rem;
    margin-bottom: 1rem;
  }
`;

const Row = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr 1fr;
  gap: 0.75rem;

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
`;

const Result = styled.div`
  background: ${colors.primaryLight};
  border-radius: 12px;
  padding: 1rem;
  text-align: center;

  strong {
    display: block;
    font-size: 1.5rem;
    color: ${colors.primary};
    margin: 0.25rem 0;
  }

  small {
    color: ${colors.subText};
  }

  a {
    display: inline-block;
    margin-top: 0.5rem;
    color: ${colors.primary};
    font-weight: 700;
    font-size: 0.9rem;
  }
`;

/** 목표액 역산 (원페이저 P2): 만기에 받고 싶은 금액 → 매월(또는 한 번에) 넣을 금액 */
export default function GoalCalculator() {
  const [productType, setProductType] = useState<ProductType>('savings');
  const [target, setTarget] = useState(5_000_000);
  const [months, setMonths] = useState(12);
  const [rate, setRate] = useState(3.5);

  let plan: ReturnType<typeof requiredAmount> | null = null;
  try {
    if (target <= 1_000_000_000_000 && Number.isInteger(months) && months <= 120)
      plan = requiredAmount({ productType, target, annualRate: rate, months });
  } catch {
    plan = null;
  }
  const isSavings = productType === 'savings';
  const compareHref = `/compare?type=${productType}&amount=${plan?.amount ?? ''}&months=${months}&tax=normal`;

  return (
    <Card aria-labelledby="goal-calc">
      <h2 id="goal-calc">
        <FaBullseye aria-hidden /> 목표 금액으로 거꾸로 계산
      </h2>
      <p>만기에 받고 싶은 금액을 넣으면, 얼마씩 넣어야 하는지 알려 드려요. (세후 · 단리 · 일반과세 기준)</p>
      <label htmlFor="goal-type">상품 종류</label>
      <select
        id="goal-type"
        value={productType}
        onChange={(e) => setProductType(e.target.value as ProductType)}
      >
        <option value="savings">적금 (매월 납입)</option>
        <option value="deposit">예금 (목돈 예치)</option>
      </select>
      <Row>
        <div>
          <label htmlFor="goal-target">목표 금액(원)</label>
          <input
            id="goal-target"
            type="number"
            min={1}
            step={100000}
            value={target}
            onChange={(e) => setTarget(Number(e.target.value))}
          />
        </div>
        <div>
          <label htmlFor="goal-months">기간(개월)</label>
          <input
            id="goal-months"
            type="number"
            min={1}
            max={120}
            value={months}
            onChange={(e) => setMonths(Number(e.target.value))}
          />
        </div>
        <div>
          <label htmlFor="goal-rate">연 금리(%)</label>
          <input
            id="goal-rate"
            type="number"
            min={0}
            step={0.1}
            value={rate}
            onChange={(e) => setRate(Number(e.target.value))}
          />
        </div>
      </Row>
      {plan ? (
        <Result role="status">
          <small>{isSavings ? `${months}개월 동안 매월` : '처음에 한 번'}</small>
          <strong>{formatWon(plan.amount)}</strong>
          <small>
            넣으면 만기에 {formatWon(plan.result.total)} (원금 {formatWon(plan.result.principal)} + 세후 이자{' '}
            {formatWon(plan.result.netInterest)})
          </small>
          <br />
          <Link to={compareHref}>이 금액으로 상품 비교하기 →</Link>
        </Result>
      ) : (
        <p className="error">목표 금액·기간은 0보다 크고, 금리는 0 이상이어야 합니다.</p>
      )}
    </Card>
  );
}
