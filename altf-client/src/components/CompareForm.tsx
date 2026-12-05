import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import styled from '@emotion/styled';
import { FaSearch } from 'react-icons/fa';
import { TAX_LABELS, TERM_OPTIONS } from '../lib/compare';
import { colors } from '../styles/theme';
import type { CompareInput, ProductType, TaxType } from '../types';

const Form = styled.form`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.25rem;
  margin-bottom: 1.5rem;
`;

const Tabs = styled.div`
  display: flex;
  gap: 0.5rem;
  margin-bottom: 1rem;
`;

const Tab = styled.button<{ $active: boolean }>`
  flex: 1;
  padding: 0.7rem;
  border-radius: 12px;
  border: 1px solid ${(p) => (p.$active ? colors.primary : colors.border)};
  background: ${(p) => (p.$active ? colors.primaryLight : colors.white)};
  color: ${(p) => (p.$active ? colors.primary : colors.subText)};
  font-weight: 700;

  &:hover {
    background: ${colors.primaryLight};
  }
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr) auto;
  gap: 0.75rem;
  align-items: end;

  input,
  select {
    margin-bottom: 0;
  }

  @media (max-width: 800px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const Submit = styled.button`
  background: ${colors.primary};
  color: white;
  border: none;
  border-radius: 8px;
  padding: 0.6rem 1.2rem;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.4rem;

  &:hover {
    background: ${colors.primaryDark};
  }

  @media (max-width: 800px) {
    grid-column: 1 / -1;
  }
`;

const FieldError = styled.p`
  color: ${colors.danger};
  font-size: 0.85rem;
  margin-top: 0.5rem;
`;

const SearchRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  border: 1px solid ${colors.border};
  border-radius: 10px;
  padding: 0 0.75rem;
  margin-bottom: 0.75rem;
  background: ${colors.white};

  svg {
    color: ${colors.subText};
    flex: none;
  }

  input {
    border: none;
    margin: 0;
    padding: 0.6rem 0;
    outline: none;
  }
`;

interface FormValues {
  amount: number;
  months: number;
  taxType: TaxType;
  bank: string;
  keyword: string;
}

interface Props {
  value: CompareInput;
  banks: string[];
  onChange: (next: CompareInput) => void;
}

/** 비교 조건 입력 폼 (react-hook-form으로 금액·기간을 검증한 뒤 URL에 반영) */
function CompareForm({ value, banks, onChange }: Props) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: value,
  });

  // 뒤로가기 등으로 URL이 바뀌면 폼 값도 맞춥니다.
  useEffect(() => {
    reset(value);
  }, [value, reset]);

  const isSavings = value.productType === 'savings';
  const switchType = (productType: ProductType) => {
    if (productType === value.productType) return;
    // 예금은 목돈, 적금은 월 납입액이라 단위가 달라 기본 금액도 바꿉니다.
    onChange({ ...value, productType, amount: productType === 'deposit' ? 10_000_000 : 300_000 });
  };

  return (
    <Form onSubmit={handleSubmit((form) => onChange({ ...value, ...form }))} aria-label="비교 조건">
      <Tabs role="tablist">
        <Tab
          type="button"
          role="tab"
          aria-selected={isSavings}
          $active={isSavings}
          onClick={() => switchType('savings')}
        >
          적금 (매월 납입)
        </Tab>
        <Tab
          type="button"
          role="tab"
          aria-selected={!isSavings}
          $active={!isSavings}
          onClick={() => switchType('deposit')}
        >
          예금 (목돈 예치)
        </Tab>
      </Tabs>
      <SearchRow>
        <FaSearch aria-hidden />
        <input
          id="keyword"
          type="search"
          aria-label="상품명·은행 검색"
          maxLength={50}
          placeholder="상품명·은행 검색 (예: 청년, 저축은행)"
          {...register('keyword')}
        />
      </SearchRow>
      <Grid>
        <div>
          <label htmlFor="amount">{isSavings ? '월 납입액(원)' : '예치금(원)'}</label>
          <input
            id="amount"
            type="number"
            step={10000}
            {...register('amount', {
              valueAsNumber: true,
              required: '금액을 입력하세요.',
              min: { value: 1000, message: '금액은 1,000원 이상이어야 합니다.' },
              max: { value: 10_000_000_000, message: '금액이 너무 큽니다.' },
              validate: (v) => Number.isInteger(v) || '금액은 원 단위 정수로 입력하세요.',
            })}
          />
        </div>
        <div>
          <label htmlFor="months">기간</label>
          <select id="months" {...register('months', { valueAsNumber: true })}>
            {TERM_OPTIONS.map((term) => (
              <option key={term} value={term}>
                {term}개월
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="taxType">과세 유형</label>
          <select id="taxType" {...register('taxType')}>
            {(Object.keys(TAX_LABELS) as TaxType[]).map((tax) => (
              <option key={tax} value={tax}>
                {TAX_LABELS[tax]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="bank">은행</label>
          <select id="bank" {...register('bank')}>
            <option value="">전체</option>
            {banks.map((bank) => (
              <option key={bank} value={bank}>
                {bank}
              </option>
            ))}
          </select>
        </div>
        <Submit type="submit">
          <FaSearch /> 비교하기
        </Submit>
      </Grid>
      {errors.amount && <FieldError role="alert">{errors.amount.message}</FieldError>}
    </Form>
  );
}

export default CompareForm;
