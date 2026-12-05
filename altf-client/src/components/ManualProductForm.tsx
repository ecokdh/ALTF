import { useFieldArray, useForm } from 'react-hook-form';
import styled from '@emotion/styled';
import { FaPlus, FaTrash } from 'react-icons/fa';
import { colors } from '../styles/theme';
import type { ManualProductInput } from '../services/adminApi';
import type { Product } from '../types';

const Form = styled.form`
  background: ${colors.white};
  border: 1px solid ${colors.primary};
  border-radius: 16px;
  padding: 1.25rem;
  display: grid;
  gap: 0.75rem;

  h3 {
    font-size: 1.05rem;
  }

  h4 {
    font-size: 0.95rem;
    margin-top: 0.5rem;
  }

  input,
  select,
  textarea {
    margin: 0;
  }

  textarea {
    min-height: 4rem;
    resize: vertical;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.75rem;
  }

  .wide {
    grid-column: 1 / -1;
  }

  .option {
    display: grid;
    grid-template-columns: repeat(5, 1fr) auto;
    gap: 0.5rem;
    align-items: end;
  }

  .condition {
    display: grid;
    grid-template-columns: 1fr 7rem auto;
    gap: 0.5rem;
    align-items: end;
  }

  label {
    font-size: 0.82rem;
    margin-bottom: 0.2rem;
  }

  [role='alert'] {
    color: ${colors.danger};
    font-size: 0.8rem;
  }

  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }

  .primary {
    background: ${colors.primary};
    color: white;
    border: none;
    font-weight: 700;
  }

  @media (max-width: 700px) {
    .grid,
    .option {
      grid-template-columns: 1fr 1fr;
    }
  }
`;

type FormValues = Omit<ManualProductInput, 'maxLimit'> & { maxLimit: string };

const toForm = (product?: Product): FormValues => ({
  productType: product?.productType ?? 'savings',
  bankName: product?.bankName ?? '',
  productName: product?.productName ?? '',
  joinWay: product?.joinWay.join(',') ?? '',
  joinMember: product?.joinMember ?? '',
  joinDeny: product?.joinDeny ?? '1',
  specialCondition: product?.specialCondition ?? '',
  maturityInterest: product?.maturityInterest ?? '',
  etcNote: product?.etcNote ?? '',
  maxLimit: product?.maxLimit ? String(product.maxLimit) : '',
  options: product?.options.map((o) => ({ ...o })) ?? [
    { saveTerm: 12, interestType: 'S', reserveType: 'S', baseRate: 3, maxRate: 3.5 },
  ],
  conditions: product?.conditions.map(({ label, rate }) => ({ label, rate })) ?? [],
});

interface Props {
  /** 수정할 직접 등록 상품. 없으면 새로 등록 */
  product?: Product;
  saving: boolean;
  onSave: (input: ManualProductInput) => void;
  onCancel: () => void;
}

/** 정책 상품 직접 등록·수정 폼. 금리 옵션과 우대조건은 useFieldArray로 여러 줄을 입력합니다. */
function ManualProductForm({ product, saving, onSave, onCancel }: Props) {
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: toForm(product),
  });
  const options = useFieldArray({ control, name: 'options' });
  const conditions = useFieldArray({ control, name: 'conditions' });
  const productType = watch('productType');

  return (
    <Form
      noValidate
      aria-label="직접 등록 상품"
      onSubmit={handleSubmit((values) =>
        onSave({
          ...values,
          maxLimit: values.maxLimit.trim() ? Number(values.maxLimit) : null,
          options: values.options.map((o) => ({
            ...o,
            reserveType: values.productType === 'deposit' ? '' : o.reserveType || 'S',
            baseRate: o.baseRate === null || Number.isNaN(o.baseRate) ? null : o.baseRate,
          })),
        }),
      )}
    >
      <h3>{product ? `상품 수정 · ${product.productName}` : '정책 상품 직접 등록'}</h3>
      <div className="grid">
        <div>
          <label htmlFor="m-type">상품 종류</label>
          <select id="m-type" {...register('productType')}>
            <option value="savings">적금</option>
            <option value="deposit">예금</option>
          </select>
        </div>
        <div>
          <label htmlFor="m-bank">기관·은행</label>
          <input
            id="m-bank"
            maxLength={100}
            {...register('bankName', { validate: (v) => v.trim().length > 0 || '필수 입력' })}
          />
          {errors.bankName && <span role="alert">{errors.bankName.message}</span>}
        </div>
        <div>
          <label htmlFor="m-name">상품명</label>
          <input
            id="m-name"
            maxLength={200}
            {...register('productName', { validate: (v) => v.trim().length > 0 || '필수 입력' })}
          />
          {errors.productName && <span role="alert">{errors.productName.message}</span>}
        </div>
        <div>
          <label htmlFor="m-way">가입 방법 (쉼표로 구분)</label>
          <input id="m-way" placeholder="은행 앱,영업점" {...register('joinWay')} />
        </div>
        <div>
          <label htmlFor="m-member">가입 대상</label>
          <input id="m-member" placeholder="만 19~34세 청년" {...register('joinMember')} />
        </div>
        <div>
          <label htmlFor="m-deny">가입 제한</label>
          <select id="m-deny" {...register('joinDeny')}>
            <option value="1">제한없음</option>
            <option value="2">서민전용</option>
            <option value="3">일부제한</option>
          </select>
        </div>
        <div>
          <label htmlFor="m-limit">가입 한도(원, 선택)</label>
          <input
            id="m-limit"
            inputMode="numeric"
            {...register('maxLimit', {
              validate: (v) => !v.trim() || (/^\d+$/.test(v.trim()) && Number(v) > 0) || '양의 정수로 입력',
            })}
          />
          {errors.maxLimit && <span role="alert">{errors.maxLimit.message}</span>}
        </div>
        <div className="wide">
          <label htmlFor="m-special">우대조건 원문</label>
          <textarea id="m-special" {...register('specialCondition')} />
        </div>
        <div className="wide">
          <label htmlFor="m-etc">기타 안내</label>
          <input id="m-etc" placeholder="실제 조건은 공식 안내를 확인하세요" {...register('etcNote')} />
        </div>
      </div>

      <h4>금리 옵션</h4>
      {options.fields.map((field, index) => (
        <div className="option" key={field.id}>
          <div>
            <label htmlFor={`o-term-${index}`}>기간(개월)</label>
            <input
              id={`o-term-${index}`}
              type="number"
              {...register(`options.${index}.saveTerm`, {
                valueAsNumber: true,
                validate: (v) => (Number.isInteger(v) && v >= 1 && v <= 120) || '1~120',
              })}
            />
          </div>
          <div>
            <label htmlFor={`o-type-${index}`}>이자</label>
            <select id={`o-type-${index}`} {...register(`options.${index}.interestType`)}>
              <option value="S">단리</option>
              <option value="M">월복리</option>
            </select>
          </div>
          <div>
            <label htmlFor={`o-reserve-${index}`}>적립</label>
            <select
              id={`o-reserve-${index}`}
              disabled={productType === 'deposit'}
              {...register(`options.${index}.reserveType`)}
            >
              <option value="S">정액</option>
              <option value="F">자유</option>
            </select>
          </div>
          <div>
            <label htmlFor={`o-base-${index}`}>기본(%)</label>
            <input
              id={`o-base-${index}`}
              type="number"
              step={0.01}
              {...register(`options.${index}.baseRate`, {
                valueAsNumber: true,
                // 기본금리는 비워 둘 수 있습니다. (비우면 최고금리로 계산)
                validate: (v) => v === null || Number.isNaN(v) || (v >= 0 && v <= 100) || '0~100',
              })}
            />
          </div>
          <div>
            <label htmlFor={`o-max-${index}`}>최고(%)</label>
            <input
              id={`o-max-${index}`}
              type="number"
              step={0.01}
              {...register(`options.${index}.maxRate`, {
                valueAsNumber: true,
                validate: (v, all) => {
                  const base = all.options[index]?.baseRate;
                  if (!Number.isFinite(v) || v < 0 || v > 100) return '0~100';
                  return (
                    base === null || base === undefined || Number.isNaN(base) || v >= base || '기본금리 이상'
                  );
                },
              })}
            />
          </div>
          <button
            type="button"
            aria-label={`옵션 ${index + 1} 삭제`}
            disabled={options.fields.length === 1}
            onClick={() => options.remove(index)}
          >
            <FaTrash />
          </button>
          {(errors.options?.[index]?.saveTerm ||
            errors.options?.[index]?.baseRate ||
            errors.options?.[index]?.maxRate) && (
            <span role="alert" className="wide">
              {errors.options[index].saveTerm?.message ??
                errors.options[index].baseRate?.message ??
                errors.options[index].maxRate?.message}
            </span>
          )}
        </div>
      ))}
      <div>
        <button
          type="button"
          disabled={options.fields.length >= 20}
          onClick={() =>
            options.append({ saveTerm: 24, interestType: 'S', reserveType: 'S', baseRate: 3, maxRate: 3.5 })
          }
        >
          <FaPlus /> 옵션 추가
        </button>
      </div>

      <h4>우대조건 (사용자가 체크할 수 있는 조건)</h4>
      {conditions.fields.map((field, index) => (
        <div className="condition" key={field.id}>
          <div>
            <label htmlFor={`c-label-${index}`}>조건</label>
            <input
              id={`c-label-${index}`}
              {...register(`conditions.${index}.label`, {
                validate: (v) => v.trim().length > 0 || '필수 입력',
              })}
            />
          </div>
          <div>
            <label htmlFor={`c-rate-${index}`}>+%p</label>
            <input
              id={`c-rate-${index}`}
              type="number"
              step={0.01}
              {...register(`conditions.${index}.rate`, {
                valueAsNumber: true,
                validate: (v) => (Number.isFinite(v) && v > 0 && v <= 10) || '0 초과 10 이하',
              })}
            />
          </div>
          <button
            type="button"
            aria-label={`우대조건 ${index + 1} 삭제`}
            onClick={() => conditions.remove(index)}
          >
            <FaTrash />
          </button>
        </div>
      ))}
      <div>
        <button
          type="button"
          disabled={conditions.fields.length >= 10}
          onClick={() => conditions.append({ label: '', rate: 0.1 })}
        >
          <FaPlus /> 우대조건 추가
        </button>
      </div>

      <div className="buttons">
        <button type="button" onClick={onCancel}>
          취소
        </button>
        <button type="submit" className="primary" disabled={saving}>
          {saving ? '저장 중...' : '저장'}
        </button>
      </div>
    </Form>
  );
}

export default ManualProductForm;
