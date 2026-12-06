import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { useMutation } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { FaMagic, FaPlus, FaTrash } from 'react-icons/fa';
import { colors } from '../styles/theme';
import adminAPI, { type ConditionInput, type ConditionSuggestion } from '../services/adminApi';
import { messageOf } from '../utils/errorMessage';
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

  .ai {
    font-size: 0.85rem;
    background: #f3f0ff;
    border-radius: 8px;
    padding: 0.6rem;
  }

  .ai ul {
    margin: 0.3rem 0 0 1.1rem;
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
  const { fields, append, remove, replace } = useFieldArray({ control, name: 'conditions' });
  const [suggestion, setSuggestion] = useState<ConditionSuggestion | null>(null);
  // AI 초안: 폼을 초안으로 채우기만 하고, 저장은 관리자가 검토한 뒤 [우대조건 저장]으로 합니다.
  const aiMutation = useMutation({
    mutationFn: () => adminAPI.suggestConditions(product.id),
    onSuccess: ({ data }) => {
      setSuggestion(data);
      replace(data.conditions);
    },
  });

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
      <div>
        <button
          type="button"
          disabled={aiMutation.isPending || !product.specialCondition}
          onClick={() => aiMutation.mutate()}
        >
          <FaMagic /> {aiMutation.isPending ? 'AI가 원문을 읽는 중...' : 'AI로 초안 만들기'}
        </button>
      </div>
      {aiMutation.isError && <span role="alert">{messageOf(aiMutation.error)}</span>}
      {suggestion && (
        <div className="ai" role="status">
          AI 초안 {suggestion.conditions.length}개를 아래에 채웠어요. 원문과 비교해 고친 뒤 저장하세요. (
          {suggestion.model})
          {suggestion.exceedsMax && (
            <div role="alert">
              가산 금리 합이 원문의 우대금리 상한({suggestion.maxTotal}%p)보다 커요. 모두 동시에 받을 수
              있는지 확인하세요.
            </div>
          )}
          {suggestion.skipped.length > 0 && (
            <>
              <div>숫자가 없거나 애매해서 뺀 항목:</div>
              <ul>
                {suggestion.skipped.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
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
