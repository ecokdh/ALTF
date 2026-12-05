import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { ClipLoader } from 'react-spinners';
import { toast } from 'react-toastify';
import { FaEye, FaEyeSlash, FaPlus, FaSyncAlt } from 'react-icons/fa';
import ConditionEditor from './ConditionEditor';
import ManualProductForm from './ManualProductForm';
import { adminAPI, type ConditionInput, type ManualProductInput } from '../services/adminApi';
import { messageOf } from '../utils/errorMessage';
import { colors } from '../styles/theme';
import type { Product, ProductType } from '../types';

const Section = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.25rem;
  margin-bottom: 1.25rem;

  h2 {
    font-size: 1.1rem;
    margin-bottom: 0.5rem;
  }

  p.help {
    color: ${colors.subText};
    font-size: 0.9rem;
    margin-bottom: 0.75rem;
  }
`;

const Toolbar = styled.div`
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  align-items: center;
  margin-bottom: 0.75rem;

  input,
  select {
    width: auto;
    margin: 0;
  }

  input {
    flex: 1;
    min-width: 10rem;
  }
`;

const Primary = styled.button`
  background: ${colors.primary};
  color: white;
  border: none;
  border-radius: 8px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;

  &:hover {
    background: ${colors.primaryDark};
  }
`;

const Row = styled.article<{ $hidden: boolean }>`
  border-top: 1px solid ${colors.border};
  padding: 0.85rem 0;
  display: grid;
  gap: 0.6rem;

  .top {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    opacity: ${(p) => (p.$hidden ? 0.55 : 1)};
  }

  small {
    color: ${colors.subText};
  }

  .actions {
    display: flex;
    gap: 0.4rem;
    flex-wrap: wrap;
    align-items: center;

    button {
      font-size: 0.82rem;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
    }
  }

  .danger {
    color: ${colors.danger};
  }
`;

const Badge = styled.span<{ $tone: 'blue' | 'gray' | 'red' }>`
  font-size: 0.75rem;
  padding: 0.1rem 0.45rem;
  border-radius: 6px;
  margin-right: 0.3rem;
  background: ${(p) =>
    p.$tone === 'blue' ? colors.primaryLight : p.$tone === 'red' ? '#FFEEEE' : colors.background};
  color: ${(p) => (p.$tone === 'blue' ? colors.primary : p.$tone === 'red' ? colors.danger : colors.subText)};
`;

type Editing = { kind: 'conditions'; id: number } | { kind: 'product'; product?: Product } | null;

function AdminProductsPanel() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Editing>(null);
  const [typeFilter, setTypeFilter] = useState<'' | ProductType>('');
  const [onlyUntagged, setOnlyUntagged] = useState(false);
  const [keyword, setKeyword] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-products'],
    queryFn: adminAPI.getProducts,
  });

  // 관리자 변경은 공개 목록·상세·은행 목록 캐시에도 영향을 줍니다.
  const refresh = () => {
    for (const key of ['admin-products', 'products', 'product', 'banks']) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  };
  const onError = (err: unknown) => toast.error(messageOf(err));

  const syncMutation = useMutation({
    mutationFn: adminAPI.sync,
    onSuccess: ({ data: result }) => {
      toast.success(`동기화 완료: 예금 ${result.deposit ?? 0}개 · 적금 ${result.savings ?? 0}개`);
      refresh();
    },
    onError,
  });
  const publishMutation = useMutation({
    mutationFn: ({ id, isPublished }: { id: number; isPublished: boolean }) =>
      adminAPI.setPublished(id, isPublished),
    onSuccess: ({ data: result }) => {
      toast.success(result.isPublished ? '사용자에게 노출합니다.' : '목록에서 숨겼습니다.');
      refresh();
    },
    onError,
  });
  const conditionsMutation = useMutation({
    mutationFn: ({ id, conditions }: { id: number; conditions: ConditionInput[] }) =>
      adminAPI.replaceConditions(id, conditions),
    onSuccess: ({ data: result }) => {
      toast.success(`우대조건 ${result.saved}개를 저장했습니다.`);
      setEditing(null);
      refresh();
    },
    onError,
  });
  const saveMutation = useMutation({
    mutationFn: ({ id, input }: { id?: number; input: ManualProductInput }) =>
      id ? adminAPI.updateProduct(id, input) : adminAPI.createProduct(input),
    onSuccess: (_result, { id }) => {
      toast.success(id ? '상품을 수정했습니다.' : '상품을 등록했습니다.');
      setEditing(null);
      refresh();
    },
    onError,
  });
  const deleteMutation = useMutation({
    mutationFn: adminAPI.deleteProduct,
    onSuccess: () => {
      toast.success('삭제했습니다.');
      refresh();
    },
    onError,
  });

  const products = useMemo(() => {
    const word = keyword.trim();
    return (data?.data ?? []).filter(
      (p) =>
        (!typeFilter || p.productType === typeFilter) &&
        (!onlyUntagged || p.conditions.length === 0) &&
        (!word || p.productName.includes(word) || p.bankName.includes(word)),
    );
  }, [data, typeFilter, onlyUntagged, keyword]);

  return (
    <>
      <Section aria-labelledby="sync-title">
        <h2 id="sync-title">금감원 공시 동기화</h2>
        <p className="help">
          금융상품통합비교공시 API에서 은행·저축은행 예·적금을 받아 저장합니다. 노출 여부와 정리한 우대조건은
          유지됩니다.
        </p>
        <Primary
          type="button"
          disabled={syncMutation.isPending}
          onClick={() => syncMutation.mutate(undefined)}
        >
          <FaSyncAlt /> {syncMutation.isPending ? '동기화 중... (최대 1~2분)' : '지금 동기화'}
        </Primary>
      </Section>

      {editing?.kind === 'product' && (
        <div style={{ marginBottom: '1.25rem' }}>
          <ManualProductForm
            key={editing.product?.id ?? 'new'}
            product={editing.product}
            saving={saveMutation.isPending}
            onSave={(input) => saveMutation.mutate({ id: editing.product?.id, input })}
            onCancel={() => setEditing(null)}
          />
        </div>
      )}

      <Section aria-labelledby="products-title">
        <h2 id="products-title">상품 관리 ({products.length}개)</h2>
        <p className="help">
          우대조건을 정리하면 사용자가 비교 화면에서 체크해 금리를 다시 계산할 수 있어요.
        </p>
        <Toolbar>
          <select
            aria-label="상품 종류"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as '' | ProductType)}
          >
            <option value="">전체</option>
            <option value="savings">적금</option>
            <option value="deposit">예금</option>
          </select>
          <input
            aria-label="상품 검색"
            placeholder="은행·상품명 검색"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
          <label style={{ display: 'flex', gap: '0.3rem', alignItems: 'center', margin: 0, fontWeight: 400 }}>
            <input
              type="checkbox"
              style={{ minWidth: 0, flex: 'none' }}
              checked={onlyUntagged}
              onChange={(e) => setOnlyUntagged(e.target.checked)}
            />
            우대조건 미정리만
          </label>
          {editing?.kind !== 'product' && (
            <Primary type="button" onClick={() => setEditing({ kind: 'product' })}>
              <FaPlus /> 정책 상품 등록
            </Primary>
          )}
        </Toolbar>

        {isLoading ? (
          <div className="loading">
            <ClipLoader color={colors.primary} size={36} />
          </div>
        ) : error ? (
          <div className="error" role="alert">
            상품을 불러오지 못했습니다: {messageOf(error)}
          </div>
        ) : products.length === 0 ? (
          <p className="help">조건에 맞는 상품이 없습니다.</p>
        ) : (
          products.map((product) => (
            <Row key={product.id} $hidden={!product.isPublished} aria-label={product.productName}>
              <div className="top">
                <div>
                  <div>
                    <Badge $tone={product.source === 'fss' ? 'blue' : 'gray'}>
                      {product.source === 'fss' ? '공시' : '직접 등록'}
                    </Badge>
                    <Badge $tone="gray">{product.productType === 'savings' ? '적금' : '예금'}</Badge>
                    {!product.isPublished && <Badge $tone="red">숨김</Badge>}
                    {product.conditions.length === 0 && <Badge $tone="red">우대조건 미정리</Badge>}
                  </div>
                  <strong>
                    {product.bankName} · {product.productName}
                  </strong>
                  <br />
                  <small>
                    #{product.id} · 금리 옵션 {product.options.length}개 · 우대조건{' '}
                    {product.conditions.length}개
                    {product.disclosureMonth && ` · 공시 ${product.disclosureMonth}`}
                  </small>
                </div>
                <div className="actions">
                  <button
                    type="button"
                    aria-pressed={product.isPublished}
                    disabled={publishMutation.isPending}
                    onClick={() =>
                      publishMutation.mutate({ id: product.id, isPublished: !product.isPublished })
                    }
                  >
                    {product.isPublished ? (
                      <>
                        <FaEyeSlash /> 숨기기
                      </>
                    ) : (
                      <>
                        <FaEye /> 노출하기
                      </>
                    )}
                  </button>
                  <button type="button" onClick={() => setEditing({ kind: 'conditions', id: product.id })}>
                    우대조건 정리
                  </button>
                  {product.source === 'manual' && (
                    <>
                      <button type="button" onClick={() => setEditing({ kind: 'product', product })}>
                        수정
                      </button>
                      <button
                        type="button"
                        className="danger"
                        disabled={deleteMutation.isPending}
                        onClick={() => {
                          if (
                            window.confirm(`'${product.productName}'을(를) 삭제할까요? 되돌릴 수 없습니다.`)
                          ) {
                            deleteMutation.mutate(product.id);
                          }
                        }}
                      >
                        삭제
                      </button>
                    </>
                  )}
                </div>
              </div>
              {editing?.kind === 'conditions' && editing.id === product.id && (
                <ConditionEditor
                  product={product}
                  saving={conditionsMutation.isPending}
                  onSave={(conditions) => conditionsMutation.mutate({ id: product.id, conditions })}
                  onCancel={() => setEditing(null)}
                />
              )}
            </Row>
          ))
        )}
      </Section>
    </>
  );
}

export default AdminProductsPanel;
