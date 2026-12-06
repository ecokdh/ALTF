import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { ClipLoader } from 'react-spinners';
import { toast } from 'react-toastify';
import CompareForm from '../components/CompareForm';
import CompareTable from '../components/CompareTable';
import ProductCard from '../components/ProductCard';
import { productAPI } from '../services/productApi';
import { hasApiServer } from '../services/http';
import {
  readConditionSelection,
  readMyConditionTypes,
  saveConditionSelection,
  saveMyConditionTypes,
} from '../services/conditionStore';
import { trackEvent } from '../services/events';
import { applyMyConditions } from '../lib/myConditions';
import MyConditionsPanel from '../components/MyConditionsPanel';
import { readFavorites, saveFavorites, toggleFavorite } from '../services/favoriteStore';
import {
  buildComparison,
  MAX_COMPARE,
  parseCompareInput,
  TAX_LABELS,
  toggleCompare,
  toggleCondition,
  toSearchParams,
  type ConditionSelection,
} from '../lib/compare';
import { formatWon } from '../lib/interest';
import { registerHref } from '../lib/dashboard';
import { messageOf } from '../utils/errorMessage';
import { colors } from '../styles/theme';
import type { CompareInput } from '../types';

const Heading = styled.div`
  margin-bottom: 1rem;

  h1 {
    font-size: 1.6rem;
  }

  p {
    color: ${colors.subText};
  }
`;

const Notice = styled.p`
  background: ${colors.primaryLight};
  color: ${colors.primaryDark};
  border-radius: 10px;
  padding: 0.6rem 0.9rem;
  font-size: 0.9rem;
  margin-bottom: 1rem;
`;

const Summary = styled.p`
  color: ${colors.subText};
  margin-bottom: 0.75rem;
  font-size: 0.92rem;

  strong {
    color: ${colors.text};
  }
`;

const List = styled.div`
  display: grid;
  gap: 0.75rem;
`;

const Empty = styled.div`
  background: ${colors.white};
  border: 1px dashed ${colors.border};
  border-radius: 16px;
  padding: 2.5rem 1rem;
  text-align: center;
  color: ${colors.subText};
`;

function ComparePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  // 입력값은 URL 쿼리에 둡니다. 새로고침·뒤로가기·링크 공유 시에도 같은 비교 결과가 나옵니다.
  const queryString = searchParams.toString();
  const input = useMemo(() => parseCompareInput(new URLSearchParams(queryString)), [queryString]);

  const [selection, setSelection] = useState<ConditionSelection>(readConditionSelection);
  const [picked, setPicked] = useState<number[]>([]);
  const [favorites, setFavorites] = useState<number[]>(readFavorites);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [myTypes, setMyTypes] = useState<string[]>(readMyConditionTypes);
  useEffect(() => {
    saveFavorites(favorites);
  }, [favorites]);

  useEffect(() => {
    saveConditionSelection(selection);
  }, [selection]);

  // 서버는 종류·기간으로 거른 상품과 금리만 주고, 세후 계산·정렬은 여기서 합니다.
  const productsQuery = useQuery({
    queryKey: ['products', input.productType, input.months],
    queryFn: () => productAPI.getProducts({ type: input.productType, term: input.months }),
  });
  const banksQuery = useQuery({ queryKey: ['banks'], queryFn: productAPI.getBanks });

  const rows = useMemo(
    () => buildComparison(productsQuery.data?.data ?? [], input, selection),
    [productsQuery.data, input, selection],
  );
  // 관심 상품만 보기: 순위(rank)는 전체 비교 기준 그대로 둡니다.
  const visibleRows = onlyFavorites ? rows.filter((row) => favorites.includes(row.product.id)) : rows;
  const pickedRows = picked
    .map((id) => rows.find((row) => row.product.id === id))
    .filter((row) => row !== undefined);

  // 새로 불러온 상품(기간·종류를 바꾼 경우)에도 저장해 둔 "내 조건"을 자동으로 반영합니다.
  // 이미 카드에서 직접 고친 상품은 그대로 둡니다.
  const loadedProducts = productsQuery.data?.data;
  useEffect(() => {
    if (!loadedProducts || myTypes.length === 0) return;
    const fresh = loadedProducts.filter((p) => !(p.id in selection));
    if (fresh.length === 0) return;
    setSelection((current) => applyMyConditions(fresh, myTypes, current).selection);
    // selection을 의존성에 넣으면 카드에서 체크할 때마다 다시 계산되므로 상품 목록이 바뀔 때만 실행합니다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedProducts, myTypes]);

  const handleChange = (next: CompareInput) => {
    if (next.productType !== input.productType) setPicked([]); // 예금·적금은 서로 비교하지 않습니다.
    setSearchParams(toSearchParams(next));
    trackEvent('compare_run');
  };

  const handleApplyMyConditions = () => {
    const { selection: next, matchedProducts } = applyMyConditions(loadedProducts ?? [], myTypes, selection);
    setSelection(next);
    saveMyConditionTypes(myTypes);
    trackEvent('compare_run');
    toast.success(
      myTypes.length === 0
        ? '우대조건 선택을 모두 해제했어요.'
        : `${matchedProducts}개 상품의 우대조건에 반영했어요.`,
    );
  };

  const handlePick = (productId: number) => {
    if (!picked.includes(productId) && picked.length >= MAX_COMPARE) {
      toast.info(`비교는 최대 ${MAX_COMPARE}개까지 담을 수 있어요.`);
      return;
    }
    setPicked((current) => toggleCompare(current, productId));
  };

  const amountLabel =
    input.productType === 'savings' ? `월 ${formatWon(input.amount)}` : formatWon(input.amount);

  return (
    <>
      <Heading>
        <h1>예·적금 비교</h1>
        <p>세금을 떼고 만기에 실제로 받을 금액이 많은 순서로 보여 드려요.</p>
      </Heading>

      {!hasApiServer && (
        <Notice role="note">
          서버 주소(VITE_API_BASE_URL)가 없어 샘플 상품(가상의 A·B·C·D 은행)으로 보여 주고 있어요.
        </Notice>
      )}

      <CompareForm value={input} banks={banksQuery.data?.data ?? []} onChange={handleChange} />

      <MyConditionsPanel
        selected={myTypes}
        onToggle={(key) =>
          setMyTypes((current) =>
            current.includes(key) ? current.filter((k) => k !== key) : [...current, key],
          )
        }
        onApply={handleApplyMyConditions}
      />

      <CompareTable
        rows={pickedRows}
        onRemove={(id) => setPicked((current) => current.filter((p) => p !== id))}
      />

      {productsQuery.isLoading ? (
        <div className="loading">
          <ClipLoader color={colors.primary} size={40} />
          <p>상품 금리를 불러오는 중...</p>
        </div>
      ) : productsQuery.error ? (
        <div className="error" role="alert">
          상품을 불러오지 못했습니다: {messageOf(productsQuery.error)}
        </div>
      ) : rows.length === 0 ? (
        <Empty>조건에 맞는 {input.months}개월 상품이 없어요. 기간·은행·검색어를 바꿔 보세요.</Empty>
      ) : (
        <>
          <Summary>
            <strong>
              {amountLabel} · {input.months}개월 · {TAX_LABELS[input.taxType]}
            </strong>{' '}
            기준 {rows.length}개 상품
            <label
              style={{
                display: 'inline-flex',
                gap: '0.3rem',
                alignItems: 'center',
                margin: '0 0 0 0.75rem',
                fontWeight: 400,
              }}
            >
              <input
                type="checkbox"
                style={{ width: 'auto', margin: 0 }}
                checked={onlyFavorites}
                onChange={(e) => setOnlyFavorites(e.target.checked)}
              />
              ★ 관심 상품만 ({favorites.length})
            </label>
          </Summary>
          {visibleRows.length === 0 && (
            <Empty>이 조건의 관심 상품이 없어요. 카드의 ☆를 눌러 관심 상품을 추가하세요.</Empty>
          )}
          <List>
            {visibleRows.map((row) => (
              <ProductCard
                key={row.product.id}
                row={row}
                selectedIds={selection[row.product.id] ?? []}
                picked={picked.includes(row.product.id)}
                detailHref={`/products/${row.product.id}?${queryString}`}
                registerHref={registerHref({
                  productId: row.product.id,
                  appliedRate: row.appliedRate,
                  interestType: row.option.interestType,
                  input: { ...input, amount: row.appliedAmount },
                })}
                onToggleCondition={(conditionId) =>
                  setSelection((current) => toggleCondition(current, row.product.id, conditionId))
                }
                onTogglePick={() => handlePick(row.product.id)}
                favorite={favorites.includes(row.product.id)}
                onToggleFavorite={() => setFavorites((current) => toggleFavorite(current, row.product.id))}
              />
            ))}
          </List>
        </>
      )}
    </>
  );
}

export default ComparePage;
