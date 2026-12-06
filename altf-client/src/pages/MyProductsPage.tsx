import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { ClipLoader } from 'react-spinners';
import { toast } from 'react-toastify';
import { FaDownload, FaPlus } from 'react-icons/fa';
import MyDataDemo from '../components/MyDataDemo';
import MyProductForm from '../components/MyProductForm';
import { useAuth } from '../contexts/AuthContext';
import { myProductAPI } from '../services/myProductApi';
import { trackEvent } from '../services/events';
import { productAPI } from '../services/productApi';
import {
  dDayLabel,
  expectedPayout,
  maturityStatus,
  parseRegisterPrefill,
  sortForDashboard,
  summarize,
  todayString,
} from '../lib/dashboard';
import { INTEREST_LABELS, TAX_LABELS } from '../lib/compare';
import { formatWon } from '../lib/interest';
import { messageOf } from '../utils/errorMessage';
import { colors } from '../styles/theme';
import type { MyProduct, MyProductInput } from '../types';

const Heading = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
  margin-bottom: 1rem;

  h1 {
    font-size: 1.6rem;
  }

  p {
    color: ${colors.subText};
  }
`;

const NameNotice = styled.p`
  background: ${colors.primaryLight};
  color: ${colors.primaryDark};
  border-radius: 10px;
  padding: 0.6rem 0.9rem;
  margin-bottom: 1rem;
  font-size: 0.92rem;

  a {
    font-weight: 700;
    text-decoration: underline;
  }
`;

const AddButton = styled.button`
  background: ${colors.primary};
  color: white;
  border: none;
  border-radius: 10px;
  padding: 0.65rem 1.1rem;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 0.4rem;

  &:hover {
    background: ${colors.primaryDark};
  }
`;

const Stats = styled.section`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.75rem;
  margin-bottom: 1.5rem;

  @media (max-width: 800px) {
    grid-template-columns: 1fr 1fr;
  }
`;

const Stat = styled.div`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 14px;
  padding: 1rem;

  small {
    color: ${colors.subText};
    font-size: 0.82rem;
  }

  strong {
    display: block;
    font-size: 1.25rem;
    margin-top: 0.25rem;
    word-break: keep-all;
  }

  em {
    font-style: normal;
    color: ${colors.primary};
  }
`;

const List = styled.div`
  display: grid;
  gap: 0.75rem;
`;

const Card = styled.article<{ $matured: boolean }>`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.25rem;
  opacity: ${(p) => (p.$matured ? 0.75 : 1)};

  header {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
  }

  small {
    color: ${colors.subText};
  }

  h3 {
    font-size: 1.1rem;
    margin: 0.1rem 0 0.3rem;
  }
`;

const DDay = styled.span<{ $matured: boolean }>`
  align-self: flex-start;
  font-weight: 800;
  padding: 0.3rem 0.7rem;
  border-radius: 20px;
  background: ${(p) => (p.$matured ? colors.background : colors.primaryLight)};
  color: ${(p) => (p.$matured ? colors.subText : colors.primary)};
`;

const Bar = styled.div`
  height: 8px;
  border-radius: 4px;
  background: ${colors.background};
  margin: 0.75rem 0 0.35rem;
  overflow: hidden;

  span {
    display: block;
    height: 100%;
    background: ${colors.primary};
    border-radius: 4px;
  }
`;

const Meta = styled.div`
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem;
  font-size: 0.88rem;
  color: ${colors.subText};

  strong {
    color: ${colors.text};
  }
`;

const Actions = styled.div`
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  margin-top: 0.75rem;

  button {
    font-size: 0.85rem;
    border-radius: 8px;
  }

  .danger {
    color: ${colors.danger};
  }
`;

const Empty = styled.div`
  background: ${colors.white};
  border: 1px dashed ${colors.border};
  border-radius: 16px;
  padding: 2.5rem 1rem;
  text-align: center;
  color: ${colors.subText};

  a {
    color: ${colors.primary};
    font-weight: 700;
  }
`;

type FormState =
  | { mode: 'create'; initial: Partial<MyProductInput> }
  | { mode: 'edit'; item: MyProduct }
  | null;

function MyProductsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const today = todayString();

  // 비교·상세 화면의 "내 상품에 등록" 링크로 들어오면 등록 폼을 미리 채워서 엽니다.
  const prefill = useMemo(() => parseRegisterPrefill(searchParams), [searchParams]);
  const [form, setForm] = useState<FormState>(() =>
    searchParams.get('add') === '1' ? { mode: 'create', initial: prefill } : null,
  );
  const linkedId = form?.mode === 'create' ? form.initial.productId : form?.item.productId;

  const listQuery = useQuery({ queryKey: ['my-products'], queryFn: myProductAPI.list });
  const linkedQuery = useQuery({
    queryKey: ['product', String(linkedId)],
    queryFn: () => productAPI.getProductById(linkedId!),
    enabled: Boolean(linkedId),
    retry: false,
  });

  const closeForm = () => {
    setForm(null);
    if (searchParams.has('add')) setSearchParams({}, { replace: true });
  };
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['my-products'] });

  const saveMutation = useMutation({
    mutationFn: (input: MyProductInput) =>
      form?.mode === 'edit' ? myProductAPI.update(form.item.id, input) : myProductAPI.create(input),
    onSuccess: () => {
      toast.success(form?.mode === 'edit' ? '수정했어요.' : '내 상품에 등록했어요.');
      // 이용 지표: 새로 등록한 경우만 "상품 등록"으로 셉니다.
      if (form?.mode !== 'edit') trackEvent('product_register');
      closeForm();
      void refresh();
    },
    onError: (error) => toast.error(messageOf(error)),
  });
  // 마이데이터 시연: 고른 가상 계좌를 차례로 내 상품에 등록합니다.
  const [showMyData, setShowMyData] = useState(false);
  const importMutation = useMutation({
    mutationFn: async (inputs: MyProductInput[]) => {
      for (const input of inputs) await myProductAPI.create(input);
      return inputs.length;
    },
    onSuccess: (count) => {
      toast.success(`가상 계좌 ${count}개를 내 상품에 등록했어요. (시연)`);
      trackEvent('product_register');
      setShowMyData(false);
      void refresh();
    },
    onError: (error) => {
      toast.error(messageOf(error));
      void refresh();
    },
  });
  const deleteMutation = useMutation({
    mutationFn: myProductAPI.remove,
    onSuccess: () => {
      toast.success('삭제했어요.');
      void refresh();
    },
    onError: (error) => toast.error(messageOf(error)),
  });

  const items = useMemo(() => sortForDashboard(listQuery.data?.data ?? [], today), [listQuery.data, today]);
  const summary = summarize(items, today);

  // 연결된 상품을 불러오는 중이면 폼을 잠시 기다립니다. (상품명이 비어 보이지 않도록)
  const formReady = !linkedId || !linkedQuery.isLoading;
  const linkedProduct = linkedQuery.data?.data ?? null;

  return (
    <>
      <Heading>
        <div>
          <h1>내 상품</h1>
          <p>{user?.name}님이 가입한 예·적금의 만기와 예상 수령액이에요.</p>
        </div>
        {!form && !showMyData && (
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <AddButton type="button" onClick={() => setShowMyData(true)}>
              <FaDownload /> 마이데이터로 불러오기 (시연)
            </AddButton>
            <AddButton type="button" onClick={() => setForm({ mode: 'create', initial: {} })}>
              <FaPlus /> 직접 등록
            </AddButton>
          </div>
        )}
      </Heading>

      {/* 네이버 로그인은 이름을 주지 않아 기본값 "사용자"로 가입됩니다. 직접 정하도록 안내합니다. */}
      {user?.name === '사용자' && (
        <NameNotice role="note">
          아직 이름이 정해지지 않았어요. <Link to="/account">내 정보에서 이름 설정하기</Link>
        </NameNotice>
      )}

      {showMyData && (
        <MyDataDemo
          today={today}
          existing={listQuery.data?.data ?? []}
          saving={importMutation.isPending}
          onImport={(inputs) => importMutation.mutate(inputs)}
          onClose={() => setShowMyData(false)}
        />
      )}

      {form && formReady && (
        <MyProductForm
          key={form.mode === 'edit' ? `edit-${form.item.id}` : 'create'}
          title={form.mode === 'edit' ? '내 상품 수정' : '내 상품 등록'}
          initial={form.mode === 'edit' ? { ...form.item } : form.initial}
          linkedProduct={linkedProduct}
          submitting={saveMutation.isPending}
          onSubmit={(input) => saveMutation.mutate(input)}
          onCancel={closeForm}
        />
      )}
      {form && linkedId && linkedQuery.isError && (
        <p className="error" role="alert">
          연결할 상품을 불러오지 못했어요. 은행·상품명을 직접 입력해 주세요.
        </p>
      )}

      {listQuery.isLoading ? (
        <div className="loading">
          <ClipLoader color={colors.primary} size={40} />
        </div>
      ) : listQuery.error ? (
        <div className="error" role="alert">
          내 상품을 불러오지 못했습니다: {messageOf(listQuery.error)}
        </div>
      ) : items.length === 0 ? (
        <Empty>
          아직 등록한 상품이 없어요. <Link to="/compare">상품을 비교</Link>하고 가입한 상품을 등록해 보세요.
        </Empty>
      ) : (
        <>
          <Stats aria-label="요약">
            <Stat>
              <small>가입 중인 상품</small>
              <strong>
                {summary.activeCount}개 <small>/ 전체 {summary.count}개</small>
              </strong>
            </Stat>
            <Stat>
              <small>만기 시 받을 총액</small>
              <strong>{formatWon(summary.totalAtMaturity)}</strong>
            </Stat>
            <Stat>
              <small>세후 이자 합계</small>
              <strong>
                <em>+{formatWon(summary.totalNetInterest)}</em>
              </strong>
            </Stat>
            <Stat>
              <small>다음 만기</small>
              <strong>
                {summary.next ? `${dDayLabel(summary.next.daysLeft)} · ${summary.next.productName}` : '-'}
              </strong>
            </Stat>
          </Stats>

          <List>
            {items.map((item) => {
              const status = maturityStatus(item, today);
              const payout = expectedPayout(item);
              return (
                <Card key={item.id} $matured={status.matured} aria-label={item.productName}>
                  <header>
                    <div>
                      <small>
                        {item.bankName} · {item.productType === 'savings' ? '적금' : '예금'}
                      </small>
                      <h3>{item.productName}</h3>
                      <small>
                        {item.productType === 'savings'
                          ? `월 ${formatWon(item.amount)}`
                          : formatWon(item.amount)}{' '}
                        · 연 {item.appliedRate.toFixed(2)}% {INTEREST_LABELS[item.interestType]} ·{' '}
                        {TAX_LABELS[item.taxType]}
                      </small>
                    </div>
                    <DDay $matured={status.matured}>
                      {status.upcoming ? '가입 예정' : dDayLabel(status.daysLeft)}
                    </DDay>
                  </header>
                  <Bar
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(status.progress * 100)}
                    aria-label="만기까지 진행률"
                  >
                    <span style={{ width: `${status.progress * 100}%` }} />
                  </Bar>
                  <Meta>
                    <span>
                      {item.startDate} → {item.maturityDate} ({Math.round(status.progress * 100)}%)
                    </span>
                    <span>
                      예상 수령액 <strong>{formatWon(payout.total)}</strong> (세후 이자{' '}
                      {formatWon(payout.netInterest)})
                    </span>
                  </Meta>
                  {item.memo && <Meta style={{ marginTop: '0.4rem' }}>메모: {item.memo}</Meta>}
                  <Actions>
                    <button type="button" onClick={() => setForm({ mode: 'edit', item })}>
                      수정
                    </button>
                    <button
                      type="button"
                      className="danger"
                      disabled={deleteMutation.isPending}
                      onClick={() => {
                        if (window.confirm(`'${item.productName}'을(를) 내 상품에서 삭제할까요?`))
                          deleteMutation.mutate(item.id);
                      }}
                    >
                      삭제
                    </button>
                  </Actions>
                </Card>
              );
            })}
          </List>
        </>
      )}
    </>
  );
}

export default MyProductsPage;
