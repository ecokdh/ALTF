import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { productAPI } from '../services/productApi';
import { colors } from '../styles/theme';

const Section = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.25rem;
  max-width: 560px;
  margin: 0 auto 2.5rem;

  h2 {
    font-size: 1.1rem;
  }

  > p {
    color: ${colors.subText};
    font-size: 0.85rem;
    margin: 0.25rem 0 0.75rem;
  }

  ol {
    list-style: none;
    display: grid;
    gap: 0.4rem;
  }

  a {
    display: grid;
    grid-template-columns: 1.6rem 1fr auto;
    gap: 0.6rem;
    align-items: center;
    padding: 0.55rem 0.4rem;
    border-radius: 10px;

    &:hover {
      background: ${colors.background};
    }
  }

  .rank {
    font-weight: 800;
    color: ${colors.primary};
    text-align: center;
  }

  small {
    color: ${colors.subText};
  }

  .rate {
    font-weight: 700;
    text-align: right;
  }
`;

/** 많이 담은 상품 (5·8주차 "인기 목록"). 추천이 아니라 ALTF 이용자의 등록 통계입니다. */
export default function PopularProducts() {
  const { data } = useQuery({ queryKey: ['popular-products'], queryFn: productAPI.getPopular });
  const items = data?.data ?? [];
  // 통계가 없으면(서버 없음·등록 0건) 섹션을 숨깁니다.
  if (items.length === 0) return null;

  return (
    <Section aria-labelledby="popular-title">
      <h2 id="popular-title">ALTF 이용자가 많이 담은 상품</h2>
      <p>내 상품에 등록한 사람 수 기준이에요. 추천이 아니라 이용 통계입니다.</p>
      <ol>
        {items.map((product, index) => {
          const maxRate = Math.max(...product.options.map((o) => o.maxRate));
          return (
            <li key={product.id}>
              <Link
                to={`/products/${product.id}?type=${product.productType}&amount=${product.productType === 'deposit' ? 10_000_000 : 300_000}`}
              >
                <span className="rank">{index + 1}</span>
                <span>
                  {product.productName}
                  <br />
                  <small>
                    {product.bankName} · {product.productType === 'savings' ? '적금' : '예금'} ·{' '}
                    {product.holders}명
                  </small>
                </span>
                <span className="rate">최고 {maxRate.toFixed(2)}%</span>
              </Link>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
