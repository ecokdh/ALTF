import { FSS_ATTRIBUTION } from '../lib/dataSource';
import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { FaArrowLeft } from 'react-icons/fa';
import { ClipLoader } from 'react-spinners';
import { productAPI } from '../services/productApi';
import { readConditionSelection, saveConditionSelection } from '../services/conditionStore';
import {
  cappedAmount,
  INTEREST_LABELS,
  JOIN_DENY_LABELS,
  parseCompareInput,
  rateFor,
  RESERVE_LABELS,
  TAX_LABELS,
  toggleCondition,
  type ConditionSelection,
} from '../lib/compare';
import { calcMaturity, formatWon } from '../lib/interest';
import { registerHref } from '../lib/dashboard';
import { messageOf } from '../utils/errorMessage';
import { colors } from '../styles/theme';

const Container = styled.div`
  max-width: 860px;
  margin: 0 auto;
  display: grid;
  gap: 1rem;
`;

const Back = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: ${colors.subText};
  width: fit-content;

  &:hover {
    color: ${colors.text};
  }
`;

const Section = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.25rem;
  overflow-x: auto;

  h2 {
    font-size: 1.05rem;
    margin-bottom: 0.75rem;
  }
`;

const Head = styled(Section)`
  small {
    color: ${colors.subText};
  }

  h1 {
    font-size: 1.5rem;
    margin: 0.2rem 0 0.5rem;
  }

  p {
    color: ${colors.subText};
    font-size: 0.92rem;
  }
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  min-width: 520px;

  th,
  td {
    padding: 0.55rem 0.5rem;
    white-space: nowrap;
    border-bottom: 1px solid ${colors.border};
    text-align: right;
    font-size: 0.92rem;
  }

  th {
    color: ${colors.subText};
    font-weight: 600;
  }

  th:first-of-type,
  td:first-of-type {
    text-align: left;
  }

  tr.current td {
    background: ${colors.primaryLight};
    font-weight: 700;
  }

  a.register {
    color: ${colors.primary};
    font-weight: 600;
    font-size: 0.85rem;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
  }
`;

const Checks = styled.div`
  display: grid;
  gap: 0.4rem;

  label {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    font-weight: 400;
    cursor: pointer;
  }

  input {
    width: auto;
    margin: 0;
  }
`;

const Info = styled.dl`
  display: grid;
  grid-template-columns: 8rem 1fr;
  gap: 0.6rem 1rem;

  dt {
    color: ${colors.subText};
  }

  dd {
    white-space: pre-line;
  }

  @media (max-width: 600px) {
    grid-template-columns: 1fr;

    dd {
      margin-bottom: 0.4rem;
    }
  }
`;

const Muted = styled.p`
  color: ${colors.subText};
  font-size: 0.88rem;
`;

function ProductDetailPage() {
  const { id } = useParams<'id'>();
  const [searchParams] = useSearchParams();
  const queryString = searchParams.toString();
  // 비교 화면에서 넘어온 금액·기간·과세 조건을 그대로 이어 받습니다.
  const input = useMemo(() => parseCompareInput(new URLSearchParams(queryString)), [queryString]);

  const [selection, setSelection] = useState<ConditionSelection>(readConditionSelection);
  useEffect(() => {
    saveConditionSelection(selection);
  }, [selection]);

  const { data, isLoading, error } = useQuery({
    queryKey: ['product', id],
    queryFn: () => {
      if (id === undefined) throw new Error('상품 ID가 없습니다.');
      return productAPI.getProductById(id);
    },
    enabled: id !== undefined,
  });

  const backHref = `/compare${queryString ? `?${queryString}` : ''}`;

  if (isLoading) {
    return (
      <div className="loading">
        <ClipLoader color={colors.primary} size={40} />
      </div>
    );
  }
  if (error || !data?.data) {
    return (
      <Container>
        <Back to={backHref}>
          <FaArrowLeft /> 비교로 돌아가기
        </Back>
        <div className="error" role="alert">
          {error ? messageOf(error) : '상품을 찾을 수 없습니다.'}
        </div>
      </Container>
    );
  }

  const product = data.data;
  const selectedIds = selection[product.id] ?? [];
  // 가입 한도를 넘는 금액은 한도까지만 계산합니다. (비교 화면과 같은 기준)
  const amount = cappedAmount(product, input.amount);
  const amountLabel =
    (product.productType === 'savings' ? `월 ${formatWon(amount)}` : formatWon(amount)) +
    (amount < input.amount ? ` (가입 한도, 입력 ${formatWon(input.amount)})` : '');

  return (
    <Container>
      <Back to={backHref}>
        <FaArrowLeft /> 비교로 돌아가기
      </Back>

      <Head as="header">
        <small>
          {product.bankName} · {product.productType === 'savings' ? '적금' : '예금'}
        </small>
        <h1>{product.productName}</h1>
        <p>
          {product.source === 'fss'
            ? `출처: ${FSS_ATTRIBUTION} (${product.disclosureMonth.slice(0, 4)}년 ${Number(product.disclosureMonth.slice(4))}월 공시)`
            : '관리자가 직접 등록한 상품'}
        </p>
      </Head>

      {product.conditions.length > 0 && (
        <Section aria-labelledby="conditions">
          <h2 id="conditions">내가 채울 수 있는 우대조건</h2>
          <Checks>
            {product.conditions.map((c) => (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={selectedIds.includes(c.id)}
                  onChange={() => setSelection((current) => toggleCondition(current, product.id, c.id))}
                />
                {c.label} (+{c.rate.toFixed(2)}%p)
              </label>
            ))}
          </Checks>
        </Section>
      )}

      <Section aria-labelledby="options">
        <h2 id="options">기간별 예상 수령액</h2>
        <Muted style={{ marginBottom: '0.5rem' }}>
          {amountLabel} · {TAX_LABELS[input.taxType]} 기준 · 선택한 우대조건 반영
        </Muted>
        <Table>
          <thead>
            <tr>
              <th scope="col">기간</th>
              <th scope="col">방식</th>
              <th scope="col">기본</th>
              <th scope="col">최고</th>
              <th scope="col">적용</th>
              <th scope="col">세후 이자</th>
              <th scope="col">만기 수령액</th>
              <th scope="col">
                <span className="sr-only">내 상품 등록</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {product.options.map((option) => {
              const { baseRate, appliedRate } = rateFor(option, product.conditions, selectedIds);
              const result = calcMaturity({
                productType: product.productType,
                amount,
                annualRate: appliedRate,
                months: option.saveTerm,
                interestType: option.interestType,
                taxType: input.taxType,
              });
              return (
                <tr
                  key={`${option.saveTerm}-${option.interestType}-${option.reserveType}`}
                  className={option.saveTerm === input.months ? 'current' : undefined}
                >
                  <td>{option.saveTerm}개월</td>
                  <td>
                    {INTEREST_LABELS[option.interestType]}
                    {option.reserveType && ` · ${RESERVE_LABELS[option.reserveType]}`}
                  </td>
                  <td>{baseRate.toFixed(2)}%</td>
                  <td>{option.maxRate.toFixed(2)}%</td>
                  <td>{appliedRate.toFixed(2)}%</td>
                  <td>{formatWon(result.netInterest)}</td>
                  <td>{formatWon(result.total)}</td>
                  <td>
                    <Link
                      className="register"
                      to={registerHref({
                        productId: product.id,
                        appliedRate,
                        interestType: option.interestType,
                        input: { amount, months: option.saveTerm, taxType: input.taxType },
                      })}
                    >
                      가입했어요
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      </Section>

      <Section aria-labelledby="info">
        <h2 id="info">가입 정보</h2>
        <Info>
          <dt>가입 방법</dt>
          <dd>{product.joinWay.join(', ') || '-'}</dd>
          <dt>가입 대상</dt>
          <dd>
            {product.joinMember || '-'} ({JOIN_DENY_LABELS[product.joinDeny]})
          </dd>
          <dt>가입 한도</dt>
          <dd>{product.maxLimit === null ? '제한 없음(공시 기준)' : formatWon(product.maxLimit)}</dd>
          <dt>우대 조건 원문</dt>
          <dd>{product.specialCondition || '-'}</dd>
          <dt>만기 후 이자</dt>
          <dd>{product.maturityInterest || '-'}</dd>
          <dt>기타</dt>
          <dd>{product.etcNote || '-'}</dd>
        </Info>
      </Section>

      <Muted>
        예상 금액은 매월 초 납입·원 미만 절사 기준이며, 은행의 세금 절사 방식에 따라 몇십 원 차이가 날 수
        있어요. ALTF는 상품을 추천하거나 가입을 중개하지 않습니다. 가입 전 은행에서 실제 조건을 확인하세요.{' '}
        <Link to={`/requests?productId=${product.id}`} style={{ color: colors.primary, fontWeight: 600 }}>
          금리·조건이 실제와 다른가요? 정정 요청하기
        </Link>
      </Muted>
    </Container>
  );
}

export default ProductDetailPage;
