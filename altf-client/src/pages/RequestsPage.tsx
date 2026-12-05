import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { ClipLoader } from 'react-spinners';
import { toast } from 'react-toastify';
import RequestStatusBadge from '../components/RequestStatusBadge';
import { requestAPI } from '../services/requestApi';
import { productAPI } from '../services/productApi';
import { KIND_LABELS } from '../utils/labels';
import { messageOf } from '../utils/errorMessage';
import { colors } from '../styles/theme';
import type { ProductRequestInput, RequestKind } from '../types';

const Wrap = styled.div`
  max-width: 760px;
  margin: 0 auto;
  display: grid;
  gap: 1rem;

  h1 {
    font-size: 1.6rem;
  }

  > p {
    color: ${colors.subText};
  }
`;

const Card = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.25rem;

  h2 {
    font-size: 1.05rem;
    margin-bottom: 0.75rem;
  }

  input,
  select,
  textarea {
    margin-bottom: 0;
  }

  textarea {
    min-height: 5rem;
    resize: vertical;
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.75rem;
    margin-bottom: 0.75rem;
  }

  .wide {
    grid-column: 1 / -1;
  }

  [role='alert'] {
    color: ${colors.danger};
    font-size: 0.82rem;
  }

  .linked {
    background: ${colors.primaryLight};
    color: ${colors.primaryDark};
    border-radius: 10px;
    padding: 0.6rem 0.9rem;
    margin-bottom: 0.75rem;
  }

  .primary {
    margin-top: 0.75rem;
    float: right;
    background: ${colors.primary};
    color: white;
    border: none;
    border-radius: 8px;
    padding: 0.55rem 1.1rem;
    font-weight: 700;
  }

  @media (max-width: 640px) {
    .grid {
      grid-template-columns: 1fr 1fr;
    }
  }
`;

const Item = styled.article`
  border-top: 1px solid ${colors.border};
  padding: 0.75rem 0;

  small {
    color: ${colors.subText};
  }

  p {
    margin-top: 0.3rem;
    white-space: pre-line;
    font-size: 0.92rem;
  }

  .note {
    color: ${colors.primaryDark};
  }
`;

type FormValues = Omit<ProductRequestInput, 'saveTerm' | 'rate'> & { saveTerm: string; rate: string };

/** 상품 제보·정정 요청 (8주차 "제보 → 관리자 승인" 흐름을 금융 상품에 맞춘 기능) */
export default function RequestsPage() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const linkedId = Number(params.get('productId')) || null;
  const linked = useQuery({
    queryKey: ['product', String(linkedId)],
    queryFn: () => productAPI.getProductById(linkedId!),
    enabled: linkedId !== null,
    retry: false,
  });
  // 처리 결과는 관리자가 언제든 바꿀 수 있으므로 이 화면을 열 때마다 새로 확인합니다.
  const mine = useQuery({ queryKey: ['my-requests'], queryFn: requestAPI.mine, staleTime: 0 });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: {
      kind: linkedId ? 'correction' : 'new',
      productId: linkedId,
      productType: 'savings',
      bankName: '',
      productName: '',
      // 정정 요청은 기간·금리가 선택이라 비워 두고, 새 상품 제보만 12개월로 시작합니다.
      saveTerm: linkedId ? '' : '12',
      rate: '',
      content: '',
    },
  });
  // 상품 상세의 "정정 요청" 링크로 들어오면 정정 요청, 아니면 새 상품 제보입니다.
  const kind: RequestKind = linkedId ? 'correction' : 'new';

  const create = useMutation({
    mutationFn: requestAPI.create,
    onSuccess: () => {
      toast.success('제보를 보냈어요. 관리자가 확인하면 아래 목록에 결과가 표시됩니다.');
      reset();
      if (linkedId) setParams({}, { replace: true });
      void queryClient.invalidateQueries({ queryKey: ['my-requests'] });
    },
    onError: (error) => toast.error(messageOf(error)),
  });

  return (
    <Wrap>
      <h1>상품 제보·정정 요청</h1>
      <p>
        목록에 없는 상품을 알려 주거나, 금리·우대조건이 실제와 다르면 알려 주세요. 관리자가 확인한 뒤
        반영합니다.
      </p>

      <Card aria-labelledby="request-form-title">
        <h2 id="request-form-title">제보하기</h2>
        <form
          noValidate
          onSubmit={handleSubmit((values) =>
            create.mutate({
              ...values,
              kind,
              productId: kind === 'correction' ? linkedId : null,
              saveTerm: values.saveTerm.trim() ? Number(values.saveTerm) : null,
              rate: values.rate.trim() ? Number(values.rate) : null,
              content: values.content.trim(),
            }),
          )}
        >
          {linkedId ? (
            <p className="linked">
              정정 대상:{' '}
              {linked.data
                ? `${linked.data.data.bankName} · ${linked.data.data.productName}`
                : `상품 #${linkedId}`}
            </p>
          ) : (
            <div className="grid">
              <div>
                <label htmlFor="r-type">상품 종류</label>
                <select id="r-type" {...register('productType')}>
                  <option value="savings">적금</option>
                  <option value="deposit">예금</option>
                </select>
              </div>
              <div>
                <label htmlFor="r-bank">은행</label>
                <input
                  id="r-bank"
                  maxLength={100}
                  {...register('bankName', { validate: (v) => v.trim().length > 0 || '은행을 입력하세요.' })}
                />
                {errors.bankName && <span role="alert">{errors.bankName.message}</span>}
              </div>
              <div className="wide">
                <label htmlFor="r-name">상품명</label>
                <input
                  id="r-name"
                  maxLength={200}
                  {...register('productName', {
                    validate: (v) => v.trim().length > 0 || '상품명을 입력하세요.',
                  })}
                />
                {errors.productName && <span role="alert">{errors.productName.message}</span>}
              </div>
            </div>
          )}
          <div className="grid">
            <div>
              <label htmlFor="r-term">기간(개월){kind === 'correction' && ' (선택)'}</label>
              <input
                id="r-term"
                type="number"
                {...register('saveTerm', {
                  validate: (v) => {
                    if (!v.trim()) return kind === 'correction' || '기간을 입력하세요.';
                    const n = Number(v);
                    return (Number.isInteger(n) && n >= 1 && n <= 120) || '1~120 사이 정수';
                  },
                })}
              />
              {errors.saveTerm && <span role="alert">{errors.saveTerm.message}</span>}
            </div>
            <div>
              <label htmlFor="r-rate">연 금리(%){kind === 'correction' && ' (선택)'}</label>
              <input
                id="r-rate"
                type="number"
                step={0.01}
                {...register('rate', {
                  validate: (v) => {
                    if (!v.trim()) return kind === 'correction' || '금리를 입력하세요.';
                    const n = Number(v);
                    return (Number.isFinite(n) && n >= 0 && n <= 100) || '0~100 사이';
                  },
                })}
              />
              {errors.rate && <span role="alert">{errors.rate.message}</span>}
            </div>
            <div className="wide">
              <label htmlFor="r-content">내용</label>
              <textarea
                id="r-content"
                maxLength={1000}
                placeholder="예: 은행 앱에 12개월 최고 3.7%로 나와요. 급여이체 우대가 0.3%p로 바뀌었어요."
                {...register('content', {
                  validate: (v) => v.trim().length > 0 || '내용을 입력하세요.',
                })}
              />
              {errors.content && <span role="alert">{errors.content.message}</span>}
            </div>
          </div>
          <button className="primary" disabled={create.isPending}>
            {create.isPending ? '보내는 중...' : '제보 보내기'}
          </button>
          <div style={{ clear: 'both' }} />
        </form>
      </Card>

      <Card aria-labelledby="my-requests-title">
        <h2 id="my-requests-title">내 제보</h2>
        {mine.isLoading ? (
          <div className="loading">
            <ClipLoader color={colors.primary} size={28} />
          </div>
        ) : mine.isError ? (
          <p className="error" role="alert">
            {messageOf(mine.error)}
          </p>
        ) : mine.data?.data.length === 0 ? (
          <p style={{ color: colors.subText }}>아직 보낸 제보가 없어요.</p>
        ) : (
          mine.data?.data.map((r) => (
            <Item key={r.id}>
              <RequestStatusBadge status={r.status} />{' '}
              <strong>
                [{KIND_LABELS[r.kind]}] {r.bankName} · {r.productName}
              </strong>
              <br />
              <small>{new Date(r.createdAt).toLocaleDateString('ko-KR')}</small>
              <p>{r.content}</p>
              {r.adminNote && <p className="note">관리자: {r.adminNote}</p>}
            </Item>
          ))
        )}
      </Card>
    </Wrap>
  );
}
