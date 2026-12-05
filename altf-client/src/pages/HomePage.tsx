import { useState } from 'react';
import { Link } from 'react-router-dom';
import styled from '@emotion/styled';
import { FaBalanceScale, FaCheckSquare, FaCalendarCheck } from 'react-icons/fa';
import { calcMaturity, formatWon, type ProductType } from '../lib/interest';
import { colors } from '../styles/theme';
import PopularProducts from '../components/PopularProducts';
import GoalCalculator from '../components/GoalCalculator';

const Hero = styled.section`
  text-align: center;
  padding: 3rem 1rem 2rem;

  h1 {
    font-size: clamp(1.8rem, 5vw, 2.6rem);
    margin-bottom: 0.75rem;
  }

  p {
    color: ${colors.subText};
    font-size: 1.05rem;
  }
`;

const Card = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.5rem;
  max-width: 560px;
  margin: 0 auto 2.5rem;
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
    font-size: 1.6rem;
    color: ${colors.primary};
    margin: 0.25rem 0;
  }

  small {
    color: ${colors.subText};
  }
`;

const Features = styled.section`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 1rem;
  margin-bottom: 2rem;
`;

const Feature = styled.article`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.25rem;

  svg {
    font-size: 1.6rem;
    color: ${colors.primary};
    margin-bottom: 0.5rem;
  }

  h3 {
    margin-bottom: 0.4rem;
  }

  p {
    color: ${colors.subText};
    font-size: 0.95rem;
  }
`;

const CTA = styled(Link)`
  display: inline-block;
  margin-top: 1.5rem;
  padding: 0.85rem 2rem;
  background: ${colors.primary};
  color: white;
  border-radius: 12px;
  font-weight: 700;

  &:hover {
    background: ${colors.primaryDark};
  }
`;

function HomePage() {
  // 비교 화면 전에 계산 모듈이 어떻게 동작하는지 바로 체험할 수 있는 간단 계산기
  const [productType, setProductType] = useState<ProductType>('savings');
  const [amount, setAmount] = useState(300_000);
  const [months, setMonths] = useState(12);
  const [rate, setRate] = useState(3.5);

  const valid = amount > 0 && months > 0 && rate >= 0;
  const result = valid ? calcMaturity({ productType, amount, annualRate: rate, months }) : null;

  return (
    <>
      <Hero>
        <h1>비교하고, 모으고, 만기까지</h1>
        <p>공시 금리 말고, 세금 떼고 실제로 받을 돈으로 예·적금을 비교하세요.</p>
        <CTA to="/compare">상품 비교하러 가기</CTA>
      </Hero>

      <Card aria-labelledby="quick-calc">
        <h2 id="quick-calc" style={{ marginBottom: '1rem' }}>
          빠른 세후 계산
        </h2>
        <label htmlFor="type">상품 종류</label>
        <select id="type" value={productType} onChange={(e) => setProductType(e.target.value as ProductType)}>
          <option value="savings">적금 (매월 납입)</option>
          <option value="deposit">예금 (목돈 예치)</option>
        </select>
        <Row>
          <div>
            <label htmlFor="amount">{productType === 'savings' ? '월 납입액(원)' : '예치금(원)'}</label>
            <input
              id="amount"
              type="number"
              min={1}
              step={10000}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
            />
          </div>
          <div>
            <label htmlFor="months">기간(개월)</label>
            <input
              id="months"
              type="number"
              min={1}
              max={60}
              value={months}
              onChange={(e) => setMonths(Number(e.target.value))}
            />
          </div>
          <div>
            <label htmlFor="rate">연 금리(%)</label>
            <input
              id="rate"
              type="number"
              min={0}
              step={0.1}
              value={rate}
              onChange={(e) => setRate(Number(e.target.value))}
            />
          </div>
        </Row>
        {result ? (
          <Result role="status">
            <small>만기 예상 수령액 (단리 · 일반과세 15.4%)</small>
            <strong>{formatWon(result.total)}</strong>
            <small>
              세전 이자 {formatWon(result.interest)} − 세금 {formatWon(result.tax)} = 세후 이자{' '}
              {formatWon(result.netInterest)}
            </small>
          </Result>
        ) : (
          <p className="error">금액과 기간은 0보다 커야 합니다.</p>
        )}
      </Card>

      <GoalCalculator />

      <PopularProducts />

      <Features>
        <Feature>
          <FaBalanceScale />
          <h3>실수령액 비교</h3>
          <p>금액·기간을 넣으면 세후 수령액이 많은 순으로 정렬합니다.</p>
        </Feature>
        <Feature>
          <FaCheckSquare />
          <h3>내 우대금리 반영</h3>
          <p>내가 채울 수 있는 우대조건만 골라 금리를 다시 계산합니다.</p>
        </Feature>
        <Feature>
          <FaCalendarCheck />
          <h3>만기까지 관리</h3>
          <p>가입한 상품을 등록하면 만기일·진행률을 한눈에 봅니다.</p>
        </Feature>
      </Features>
    </>
  );
}

export default HomePage;
