import { Link } from 'react-router-dom';
import styled from '@emotion/styled';
import { FaCheck, FaExclamationTriangle, FaPlus, FaRegStar, FaStar } from 'react-icons/fa';
import { formatWon } from '../lib/interest';
import { INTEREST_LABELS, RESERVE_LABELS, type CompareRow } from '../lib/compare';
import { colors } from '../styles/theme';

const Card = styled.article<{ $picked: boolean }>`
  background: ${colors.white};
  border: 1px solid ${(p) => (p.$picked ? colors.primary : colors.border)};
  box-shadow: ${(p) => (p.$picked ? `0 0 0 1px ${colors.primary}` : 'none')};
  border-radius: 16px;
  padding: 1.25rem;
  display: grid;
  grid-template-columns: 2.5rem 1fr auto;
  gap: 1rem;

  @media (max-width: 700px) {
    grid-template-columns: 2rem 1fr;
  }
`;

const Rank = styled.span<{ $top: boolean }>`
  width: 2.2rem;
  height: 2.2rem;
  border-radius: 50%;
  display: grid;
  place-items: center;
  font-weight: 800;
  background: ${(p) => (p.$top ? colors.primary : colors.background)};
  color: ${(p) => (p.$top ? colors.white : colors.subText)};
`;

const Title = styled.div`
  small {
    color: ${colors.subText};
  }

  h3 {
    font-size: 1.1rem;
    margin: 0.15rem 0 0.4rem;
  }
`;

const Star = styled.button`
  border: none;
  background: none;
  padding: 0 0.3rem;
  color: #ffb800;
  vertical-align: -2px;

  &:hover {
    background: none;
  }
`;

const Badges = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;

  span {
    font-size: 0.78rem;
    padding: 0.15rem 0.5rem;
    border-radius: 6px;
    background: ${colors.background};
    color: ${colors.subText};
  }
`;

const Money = styled.div`
  text-align: right;

  small {
    display: block;
    color: ${colors.subText};
    font-size: 0.8rem;
  }

  strong {
    display: block;
    font-size: 1.35rem;
    color: ${colors.text};
  }

  em {
    font-style: normal;
    color: ${colors.primary};
    font-weight: 700;
  }

  @media (max-width: 700px) {
    grid-column: 2;
    text-align: left;
  }
`;

const Bottom = styled.div`
  grid-column: 2 / -1;
  border-top: 1px solid ${colors.border};
  padding-top: 0.75rem;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;

  /* 왼쪽(우대조건·안내)은 남는 폭을 쓰고, 버튼은 줄을 바꾸지 않고 항상 오른쪽에 둡니다. */
  > :first-child {
    flex: 1 1 auto;
    min-width: 0;
  }
  > :last-child {
    flex: none;
    margin-left: auto;
  }

  /* 휴대폰처럼 좁은 화면에서만 버튼을 아래 줄 오른쪽으로 내립니다. */
  @media (max-width: 640px) {
    flex-wrap: wrap;
    > :last-child {
      width: 100%;
      justify-content: flex-end;
    }
  }
`;

const Conditions = styled.fieldset`
  border: none;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1rem;

  legend {
    font-size: 0.8rem;
    color: ${colors.subText};
    margin-bottom: 0.3rem;
  }

  label {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    margin: 0;
    font-weight: 400;
    font-size: 0.9rem;
    cursor: pointer;
  }

  input {
    width: auto;
    margin: 0;
  }
`;

const Muted = styled.p`
  font-size: 0.85rem;
  color: ${colors.subText};
`;

const Warning = styled.p`
  color: ${colors.danger};
  font-size: 0.85rem;
  display: flex;
  align-items: center;
  gap: 0.35rem;
  margin-top: 0.4rem;
`;

const Actions = styled.div`
  display: flex;
  gap: 0.5rem;
  align-items: center;
  flex-wrap: wrap;

  a,
  button {
    font-size: 0.9rem;
    white-space: nowrap;
    border-radius: 8px;
    padding: 0.45rem 0.85rem;
    display: flex;
    align-items: center;
    gap: 0.3rem;
  }

  a {
    border: 1px solid ${colors.border};
  }
`;

const PickButton = styled.button<{ $picked: boolean }>`
  border: 1px solid ${colors.primary};
  background: ${(p) => (p.$picked ? colors.primary : colors.white)};
  color: ${(p) => (p.$picked ? colors.white : colors.primary)};

  &:hover {
    background: ${(p) => (p.$picked ? colors.primaryDark : colors.primaryLight)};
  }
`;

interface Props {
  row: CompareRow;
  selectedIds: number[];
  picked: boolean;
  detailHref: string;
  /** 이 조건(금액·기간·적용 금리)으로 내 상품 등록 폼을 여는 링크 */
  registerHref: string;
  favorite: boolean;
  onToggleFavorite: () => void;
  onToggleCondition: (conditionId: number) => void;
  onTogglePick: () => void;
}

/** 비교 목록의 상품 한 줄: 순위 · 적용 금리 · 세후 수령액 · 내 우대조건 체크 */
function ProductCard({
  row,
  selectedIds,
  picked,
  detailHref,
  registerHref,
  favorite,
  onToggleFavorite,
  onToggleCondition,
  onTogglePick,
}: Props) {
  const { product, option, result } = row;
  const bonus = Math.round((row.appliedRate - row.baseRate) * 100) / 100;

  return (
    <Card $picked={picked} aria-label={`${row.rank}위 ${product.productName}`}>
      <Rank $top={row.rank === 1}>{row.rank}</Rank>
      <Title>
        <small>
          {product.bankName}
          <Star
            type="button"
            aria-pressed={favorite}
            aria-label={favorite ? '관심 상품에서 빼기' : '관심 상품에 추가'}
            onClick={onToggleFavorite}
          >
            {favorite ? <FaStar /> : <FaRegStar />}
          </Star>
        </small>
        <h3>{product.productName}</h3>
        <Badges>
          <span>{INTEREST_LABELS[option.interestType]}</span>
          {option.reserveType && <span>{RESERVE_LABELS[option.reserveType]}</span>}
          <span>기본 {row.baseRate.toFixed(2)}%</span>
          <span>최고 {option.maxRate.toFixed(2)}%</span>
          {product.source === 'manual' && <span>직접 등록</span>}
        </Badges>
        {row.overLimit && (
          <Warning>
            <FaExclamationTriangle /> 가입 한도가 {formatWon(row.appliedAmount)}이라{' '}
            {formatWon(row.appliedAmount)} 기준으로 계산했어요.
          </Warning>
        )}
      </Title>
      <Money>
        <small>
          적용 금리 <em>{row.appliedRate.toFixed(2)}%</em>
          {bonus > 0 && ` (우대 +${bonus.toFixed(2)}%p)`}
        </small>
        <strong>{formatWon(result.total)}</strong>
        <small>세후 이자 {formatWon(result.netInterest)}</small>
        {row.gapFromTop > 0 && <small>1위보다 {formatWon(row.gapFromTop)} 적음</small>}
      </Money>
      <Bottom>
        {product.conditions.length > 0 ? (
          <Conditions>
            <legend>내가 채울 수 있는 우대조건</legend>
            {product.conditions.map((c) => (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={selectedIds.includes(c.id)}
                  onChange={() => onToggleCondition(c.id)}
                />
                {c.label} <Muted as="span">+{c.rate.toFixed(2)}%p</Muted>
              </label>
            ))}
          </Conditions>
        ) : (
          <Muted>
            {option.baseRate === null || option.maxRate <= option.baseRate
              ? '우대금리가 없는 상품이에요. (기본금리 = 최고금리)'
              : '우대조건을 체크 항목으로 나누지 못해 기본금리로 계산했어요. 상세 보기에서 은행 원문을 확인하세요.'}
          </Muted>
        )}
        <Actions>
          <Link to={detailHref}>상세 보기</Link>
          <Link to={registerHref} title="이 금리로 내 상품에 등록">
            가입했어요
          </Link>
          <PickButton type="button" $picked={picked} onClick={onTogglePick} aria-pressed={picked}>
            {picked ? (
              <>
                <FaCheck /> 담김
              </>
            ) : (
              <>
                <FaPlus /> 비교 담기
              </>
            )}
          </PickButton>
        </Actions>
      </Bottom>
    </Card>
  );
}

export default ProductCard;
