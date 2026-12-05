import { useForm } from 'react-hook-form';
import styled from '@emotion/styled';
import { addMonths, expectedPayout, todayString } from '../lib/dashboard';
import { TAX_LABELS } from '../lib/compare';
import { formatWon } from '../lib/interest';
import { colors } from '../styles/theme';
import type { MyProductInput, Product, TaxType } from '../types';

const Form = styled.form`
  background: ${colors.white};
  border: 1px solid ${colors.primary};
  border-radius: 16px;
  padding: 1.25rem;
  margin-bottom: 1.5rem;

  h2 {
    font-size: 1.1rem;
    margin-bottom: 0.75rem;
  }

  input,
  select,
  textarea {
    margin-bottom: 0;
  }
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.75rem;

  .wide {
    grid-column: 1 / -1;
  }

  @media (max-width: 700px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const Linked = styled.p`
  background: ${colors.primaryLight};
  border-radius: 10px;
  padding: 0.6rem 0.9rem;
  margin-bottom: 0.75rem;
  color: ${colors.primaryDark};
`;

const Preview = styled.p`
  margin: 1rem 0 0.25rem;
  color: ${colors.subText};
  font-size: 0.92rem;

  strong {
    color: ${colors.text};
  }
`;

const FieldError = styled.span`
  color: ${colors.danger};
  font-size: 0.8rem;
`;

const Buttons = styled.div`
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  margin-top: 1rem;

  button {
    border-radius: 8px;
    padding: 0.55rem 1.1rem;
  }

  .primary {
    background: ${colors.primary};
    border: none;
    color: white;
    font-weight: 700;
  }

  .primary:hover {
    background: ${colors.primaryDark};
  }
`;

interface Props {
  title: string;
  initial: Partial<MyProductInput>;
  /** 비교 목록에서 고른 상품이면 이름·은행은 서버가 그 상품 값으로 저장합니다. */
  linkedProduct?: Product | null;
  submitting: boolean;
  onSubmit: (input: MyProductInput) => void;
  onCancel: () => void;
}

/** 내 상품 등록·수정 폼 (react-hook-form). 입력하는 동안 만기일·예상 수령액을 미리 보여 줍니다. */
function MyProductForm({ title, initial, linkedProduct, submitting, onSubmit, onCancel }: Props) {
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<MyProductInput>({
    defaultValues: {
      productId: null,
      productType: linkedProduct?.productType ?? 'savings',
      bankName: '',
      productName: '',
      amount: 300_000,
      appliedRate: 3,
      months: 12,
      interestType: 'S',
      taxType: 'normal',
      startDate: todayString(),
      memo: '',
      ...initial,
    },
  });
  const values = watch();
  const linked = Boolean(values.productId && linkedProduct);
  const productType = linked ? linkedProduct!.productType : values.productType;
  const validPreview =
    values.amount > 0 &&
    values.months >= 1 &&
    values.appliedRate >= 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(values.startDate);
  const preview = validPreview ? expectedPayout({ ...values, productType }) : null;

  return (
    <Form
      noValidate
      aria-label={title}
      onSubmit={handleSubmit((form) =>
        onSubmit({ ...form, productId: linked ? form.productId : null, productType, memo: form.memo.trim() }),
      )}
    >
      <h2>{title}</h2>
      {linked ? (
        <Linked>
          {linkedProduct!.bankName} · {linkedProduct!.productName} (
          {productType === 'savings' ? '적금' : '예금'})
        </Linked>
      ) : (
        <Grid style={{ marginBottom: '0.75rem' }}>
          <div>
            <label htmlFor="productType">상품 종류</label>
            <select id="productType" {...register('productType')}>
              <option value="savings">적금</option>
              <option value="deposit">예금</option>
            </select>
          </div>
          <div>
            <label htmlFor="bankName">은행</label>
            <input
              id="bankName"
              maxLength={100}
              {...register('bankName', {
                validate: (v) => linked || v.trim().length > 0 || '은행을 입력하세요.',
              })}
            />
            {errors.bankName && <FieldError role="alert">{errors.bankName.message}</FieldError>}
          </div>
          <div>
            <label htmlFor="productName">상품명</label>
            <input
              id="productName"
              maxLength={200}
              {...register('productName', {
                validate: (v) => linked || v.trim().length > 0 || '상품명을 입력하세요.',
              })}
            />
            {errors.productName && <FieldError role="alert">{errors.productName.message}</FieldError>}
          </div>
        </Grid>
      )}
      <Grid>
        <div>
          <label htmlFor="amount">{productType === 'savings' ? '월 납입액(원)' : '예치금(원)'}</label>
          <input
            id="amount"
            type="number"
            step={10000}
            {...register('amount', {
              valueAsNumber: true,
              min: { value: 1, message: '1원 이상 입력하세요.' },
              validate: (v) => Number.isInteger(v) || '원 단위 정수로 입력하세요.',
            })}
          />
          {errors.amount && <FieldError role="alert">{errors.amount.message}</FieldError>}
        </div>
        <div>
          <label htmlFor="appliedRate">적용 금리(연 %)</label>
          <input
            id="appliedRate"
            type="number"
            step={0.01}
            {...register('appliedRate', {
              valueAsNumber: true,
              min: { value: 0, message: '0 이상이어야 합니다.' },
              max: { value: 100, message: '100 이하여야 합니다.' },
              validate: (v) => Number.isFinite(v) || '금리를 입력하세요.',
            })}
          />
          {errors.appliedRate && <FieldError role="alert">{errors.appliedRate.message}</FieldError>}
        </div>
        <div>
          <label htmlFor="months">기간(개월)</label>
          <input
            id="months"
            type="number"
            {...register('months', {
              valueAsNumber: true,
              min: { value: 1, message: '1개월 이상' },
              max: { value: 120, message: '120개월 이하' },
              validate: (v) => Number.isInteger(v) || '개월 수는 정수로 입력하세요.',
            })}
          />
          {errors.months && <FieldError role="alert">{errors.months.message}</FieldError>}
        </div>
        <div>
          <label htmlFor="startDate">가입일</label>
          <input
            id="startDate"
            type="date"
            {...register('startDate', { required: '가입일을 입력하세요.' })}
          />
          {errors.startDate && <FieldError role="alert">{errors.startDate.message}</FieldError>}
        </div>
        <div>
          <label htmlFor="interestType">이자 방식</label>
          <select id="interestType" {...register('interestType')}>
            <option value="S">단리</option>
            <option value="M">월복리</option>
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
        <div className="wide">
          <label htmlFor="memo">메모 (선택)</label>
          <input id="memo" maxLength={200} placeholder="예: 월급날 자동이체" {...register('memo')} />
        </div>
      </Grid>
      {preview && (
        <Preview role="status">
          만기일 <strong>{addMonths(values.startDate, values.months)}</strong> · 예상 수령액{' '}
          <strong>{formatWon(preview.total)}</strong> (세후 이자 {formatWon(preview.netInterest)})
        </Preview>
      )}
      <Buttons>
        <button type="button" onClick={onCancel}>
          취소
        </button>
        <button type="submit" className="primary" disabled={submitting}>
          {submitting ? '저장 중...' : '저장'}
        </button>
      </Buttons>
    </Form>
  );
}

export default MyProductForm;
