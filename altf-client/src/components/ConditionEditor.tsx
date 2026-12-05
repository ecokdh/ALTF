import { useFieldArray, useForm } from 'react-hook-form';
import styled from '@emotion/styled';
import { FaPlus, FaTrash } from 'react-icons/fa';
import { colors } from '../styles/theme';
import type { ConditionInput } from '../services/adminApi';
import type { Product } from '../types';

const Box = styled.form`
  background: ${colors.background};
  border-radius: 12px;
  padding: 1rem;
  display: grid;
  gap: 0.5rem;

  .source {
    font-size: 0.85rem;
    color: ${colors.subText};
    white-space: pre-line;
    background: ${colors.white};
    border: 1px solid ${colors.border};
    border-radius: 8px;
    padding: 0.6rem;
  }

  .row {
    display: grid;
    grid-template-columns: 1fr 7rem auto;
    gap: 0.5rem;
    align-items: start;
  }

  input {
    margin: 0;
  }

  .buttons {
    display: flex;
    gap: 0.5rem;
    justify-content: space-between;
    flex-wrap: wrap;
  }

  .primary {
    background: ${colors.primary};
    color: white;
    border: none;
    font-weight: 700;
  }

  [role='alert'] {
    color: ${colors.danger};
    font-size: 0.8rem;
  }
`;

interface Props {
  product: Product;
  saving: boolean;
  onSave: (conditions: ConditionInput[]) => void;
  onCancel: () => void;
}

/** 우대조건 태깅: 공시 원문을 보면서 "사용자가 체크할 수 있는 조건"으로 정리합니다. */
function ConditionEditor({ product, saving, onSave, onCancel }: Props) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<{ conditions: ConditionInput[] }>({
    defaultValues: { conditions: product.conditions.map(({ label, rate }) => ({ label, rate })) },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'conditions' });

  return (
    <Box
      noValidate
      onSubmit={handleSubmit(({ conditions }) =>
        onSave(conditions.map((c) => ({ label: c.label.trim(), rate: c.rate }))),
      )}
    >
      <div className="source" aria-label="우대조건 원문">
        {product.specialCondition || '공시된 우대조건 원문이 없습니다.'}
      </div>
      {fields.map((field, index) => (
        <div className="row" key={field.id}>
          <div>
            <input
              aria-label={`조건 ${index + 1} 이름`}
              placeholder="예: 급여이체 실적"
              {...register(`conditions.${index}.label`, {
                validate: (v) => v.trim().length > 0 || '조건 이름을 입력하세요.',
              })}
            />
            {errors.conditions?.[index]?.label && (
              <span role="alert">{errors.conditions[index].label.message}</span>
            )}
          </div>
          <div>
            <input
              aria-label={`조건 ${index + 1} 가산 금리`}
              type="number"
              step={0.01}
              placeholder="%p"
              {...register(`conditions.${index}.rate`, {
                valueAsNumber: true,
                validate: (v) => (Number.isFinite(v) && v > 0 && v <= 10) || '0 초과 10 이하',
              })}
            />
            {errors.conditions?.[index]?.rate && (
              <span role="alert">{errors.conditions[index].rate.message}</span>
            )}
          </div>
          <button type="button" aria-label={`조건 ${index + 1} 삭제`} onClick={() => remove(index)}>
            <FaTrash />
          </button>
        </div>
      ))}
      <div className="buttons">
        <button type="button" disabled={fields.length >= 10} onClick={() => append({ label: '', rate: 0.1 })}>
          <FaPlus /> 조건 추가
        </button>
        <span>
          <button type="button" onClick={onCancel}>
            취소
          </button>{' '}
          <button type="submit" className="primary" disabled={saving}>
            {saving ? '저장 중...' : '우대조건 저장'}
          </button>
        </span>
      </div>
    </Box>
  );
}

export default ConditionEditor;
