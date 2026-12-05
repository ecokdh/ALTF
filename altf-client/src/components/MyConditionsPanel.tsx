import styled from '@emotion/styled';
import { FaCheck } from 'react-icons/fa';
import { MY_CONDITION_TYPES } from '../lib/myConditions';
import { colors } from '../styles/theme';

const Panel = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1rem 1.25rem;
  margin-bottom: 1.5rem;

  h2 {
    font-size: 1rem;
    margin-bottom: 0.25rem;
  }

  p {
    color: ${colors.subText};
    font-size: 0.85rem;
    margin-bottom: 0.75rem;
  }
`;

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
`;

const Chip = styled.button<{ $on: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  border-radius: 20px;
  padding: 0.4rem 0.85rem;
  font-size: 0.9rem;
  border: 1px solid ${(p) => (p.$on ? colors.primary : colors.border)};
  background: ${(p) => (p.$on ? colors.primaryLight : colors.white)};
  color: ${(p) => (p.$on ? colors.primary : colors.text)};
  font-weight: ${(p) => (p.$on ? 700 : 400)};

  &:hover {
    background: ${colors.primaryLight};
  }
`;

const Apply = styled.button`
  margin-left: auto;
  background: ${colors.primary};
  color: white;
  border: none;
  border-radius: 8px;
  padding: 0.5rem 1.1rem;
  font-weight: 700;

  &:hover {
    background: ${colors.primaryDark};
  }

  @media (max-width: 600px) {
    margin-left: 0;
    width: 100%;
  }
`;

interface Props {
  selected: string[];
  onToggle: (key: string) => void;
  onApply: () => void;
}

/** 내 조건 한 번 고르기 → [적용]으로 모든 상품의 우대조건에 반영 (원페이저 05 화면 구상) */
export default function MyConditionsPanel({ selected, onToggle, onApply }: Props) {
  return (
    <Panel aria-labelledby="my-conditions-title">
      <h2 id="my-conditions-title">내가 채울 수 있는 우대조건</h2>
      <p>한 번 고르고 적용하면 모든 상품에 반영돼요. 상품 카드에서 하나씩 다시 고칠 수도 있어요.</p>
      <Chips>
        {MY_CONDITION_TYPES.map((type) => {
          const on = selected.includes(type.key);
          return (
            <Chip key={type.key} type="button" $on={on} aria-pressed={on} onClick={() => onToggle(type.key)}>
              {on && <FaCheck aria-hidden />}
              {type.label}
            </Chip>
          );
        })}
        <Apply type="button" onClick={onApply}>
          적용
        </Apply>
      </Chips>
    </Panel>
  );
}
