import DataSourceNote from './DataSourceNote';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { ClipLoader } from 'react-spinners';
import { toast } from 'react-toastify';
import { FaEye, FaEyeSlash, FaMagic, FaPlus, FaSyncAlt } from 'react-icons/fa';
import ConditionEditor from './ConditionEditor';
import ManualProductForm from './ManualProductForm';
import { adminAPI, type ConditionInput, type ManualProductInput } from '../services/adminApi';
import { messageOf } from '../utils/errorMessage';
import { needsWork } from '../lib/adminProducts';
import { colors } from '../styles/theme';
import type { ConditionBatchStatus, Product, ProductType } from '../types';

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

function batchSummary(b: ConditionBatchStatus): string {
  const parts = [`저장 ${b.saved}`, `조건 없음 ${b.empty}`, `검토 필요 ${b.review}`];
  if (b.failed) parts.push(`실패 ${b.failed}`);
  return parts.join(' · ');
}

type Editing = { kind: 'conditions'; id: number } | { kind: 'product'; product?: Product } | null;

const PAGE_SIZE = 50;

function AdminProductsPanel() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<Editing>(null);
  const [typeFilter, setTypeFilter] = useState<'' | ProductType>('');
  // 기본은 손봐야 하는 상품만 보여 줍니다. (정리된 상품·원문 없는 상품은 체크를 끄면 보임)
  const [onlyUntagged, setOnlyUntagged] = useState(true);
  const [keyword, setKeyword] = useState('');
  // 공시 상품이 수백 개라 한 번에 다 그리지 않고 나눠서 보여 줍니다.
  const [visible, setVisible] = useState(PAGE_SIZE);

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

  // 우대조건 AI 일괄 정리: 진행 중이면 2초마다 진행 상황을 다시 받습니다.
  const batchQuery = useQuery({
    queryKey: ['ai-fill'],
    queryFn: adminAPI.getConditionBatch,
    refetchInterval: (query) => (query.state.data?.data.running ? 2000 : false),
  });
  const batch = batchQuery.data?.data;
  const wasRunning = useRef(false);
  useEffect(() => {
    if (!batch) return;
    if (wasRunning.current && !batch.running) {
      if (batch.stoppedReason) toast.error(`우대조건 AI 정리가 멈췄습니다: ${batch.stoppedReason}`);
      else toast.success(`우대조건 AI 정리 완료: ${batchSummary(batch)}`);
      refresh();
    }
    wasRunning.current = batch.running;
    // refresh는 매 렌더마다 새로 만들어지지만 내용이 같아 의존성에서 뺍니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batch]);
  const batchMutation = useMutation({
    mutationFn: adminAPI.startConditionBatch,
    onSuccess: ({ data: result }) => {
      if (!result.running && result.pending === 0) toast.info('새로 정리할 상품이 없습니다.');
      void queryClient.invalidateQueries({ queryKey: ['ai-fill'] });
    },
    onError,
  });

  const refreshMutation = useMutation({
    mutationFn: adminAPI.refreshFss,
    onSuccess: ({ data: result }) => {
      toast.success(`금감원에서 다시 받았습니다: 예금 ${result.deposit}개 · 적금 ${result.savings}개`);
      refresh();
      void queryClient.invalidateQueries({ queryKey: ['fss-source'] });
      void queryClient.invalidateQueries({ queryKey: ['ai-fill'] });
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
        (!onlyUntagged || needsWork(p)) &&
        (!word || p.productName.includes(word) || p.bankName.includes(word)),
    );
  }, [data, typeFilter, onlyUntagged, keyword]);

  return (
    <>
      <Section aria-labelledby="sync-title">
        <h2 id="sync-title">금감원 공시 정보</h2>
        <DataSourceNote />
        <p className="help">
          금감원 오픈 API 이용약관(제9조 ③)에 따라 공시 내용은 DB에 저장하지 않고, 서버가 실시간으로 받아
          1시간마다 새로 고칩니다. DB에는 상품 코드와 우리가 정한 노출 여부·우대조건 정리만 남습니다.
        </p>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <Primary
            type="button"
            disabled={refreshMutation.isPending || batch?.running}
            onClick={() => refreshMutation.mutate()}
          >
            <FaSyncAlt /> {refreshMutation.isPending ? '불러오는 중...' : '지금 다시 불러오기'}
          </Primary>
          <Primary
            type="button"
            disabled={batchMutation.isPending || batch?.running || !batch?.pending}
            onClick={() => {
              if (
                window.confirm(
                  `아직 정리되지 않은 상품 ${batch?.pending ?? 0}개의 우대조건을 AI로 정리해 바로 저장할까요?
이미 정리된 상품은 다시 돌리지 않습니다.`,
                )
              )
                batchMutation.mutate();
            }}
          >
            <FaMagic />{' '}
            {batch?.running
              ? `AI 정리 중... (${batch.done}/${batch.total})`
              : `우대조건 AI 정리 (${batch?.pending ?? 0}개)`}
          </Primary>
        </div>
        {batch?.running && (
          <p className="help" role="status" style={{ marginTop: '0.5rem' }}>
            {batch.done}/{batch.total}개 처리 · {batchSummary(batch)} — 창을 닫아도 서버에서 계속 진행됩니다.
          </p>
        )}
        {!batch?.running && batch?.finishedAt && (
          <p className="help" role="status" style={{ marginTop: '0.5rem' }}>
            마지막 AI 정리: {batch.total}개 중 {batchSummary(batch)}
            {batch.stoppedReason && ` (중단: ${batch.stoppedReason})`}
          </p>
        )}
        <p className="help" style={{ marginTop: '0.5rem' }}>
          [우대조건 AI 정리]는 원문이 있고 아직 우대조건이 없는 상품만 돌려 바로 저장합니다. 합계가 공시
          최고금리를 넘는 등 이상한 결과는 저장하지 않고 "AI 검토 필요"로 남깁니다.
        </p>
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
            정리 필요한 상품만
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
          <>
            {products.slice(0, visible).map((product) => (
              <Row key={product.id} $hidden={!product.isPublished} aria-label={product.productName}>
                <div className="top">
                  <div>
                    <div>
                      <Badge $tone={product.source === 'fss' ? 'blue' : 'gray'}>
                        {product.source === 'fss' ? '공시' : '직접 등록'}
                      </Badge>
                      <Badge $tone="gray">{product.productType === 'savings' ? '적금' : '예금'}</Badge>
                      {!product.isPublished && <Badge $tone="red">숨김</Badge>}
                      {product.aiStatus === 'review' && product.conditions.length === 0 ? (
                        <Badge $tone="red">AI 검토 필요</Badge>
                      ) : product.conditions.length > 0 ? (
                        product.aiStatus === 'saved' && <Badge $tone="blue">AI 정리</Badge>
                      ) : !product.hasConditionText ? (
                        <Badge $tone="gray">우대조건 없음</Badge>
                      ) : product.aiStatus === 'empty' ? (
                        <Badge $tone="gray">나눌 조건 없음</Badge>
                      ) : (
                        <Badge $tone="red">우대조건 미정리</Badge>
                      )}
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
            ))}
            {products.length > visible && (
              <Primary type="button" onClick={() => setVisible((n) => n + PAGE_SIZE)}>
                더 보기 ({visible}/{products.length})
              </Primary>
            )}
          </>
        )}
      </Section>
    </>
  );
}

export default AdminProductsPanel;
