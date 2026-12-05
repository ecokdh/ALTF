import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { ClipLoader } from 'react-spinners';
import { toast } from 'react-toastify';
import { requestAPI } from '../services/requestApi';
import { messageOf } from '../utils/errorMessage';
import { colors } from '../styles/theme';
import RequestStatusBadge from './RequestStatusBadge';
import { KIND_LABELS } from '../utils/labels';
import type { RequestStatus } from '../types';

const Section = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.25rem;

  h2 {
    font-size: 1.1rem;
    margin-bottom: 0.5rem;
  }

  p.help {
    color: ${colors.subText};
    font-size: 0.9rem;
    margin-bottom: 0.75rem;
  }

  select {
    width: auto;
  }
`;

const Item = styled.article`
  border-top: 1px solid ${colors.border};
  padding: 0.85rem 0;
  display: grid;
  gap: 0.4rem;

  small {
    color: ${colors.subText};
  }

  .content {
    white-space: pre-line;
    background: ${colors.background};
    border-radius: 8px;
    padding: 0.6rem;
    font-size: 0.92rem;
  }

  .actions {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    align-items: center;

    input {
      flex: 1;
      min-width: 12rem;
      margin: 0;
    }

    button {
      border-radius: 8px;
      font-size: 0.85rem;
    }
  }

  .approve {
    background: ${colors.primary};
    color: white;
    border: none;
    font-weight: 700;
  }
`;

/** 제보 검토: 승인하면 SQL 트랜잭션이 (새 상품이면) 숨김 상품을 만들고 상태를 바꿉니다. */
export default function AdminRequestsPanel() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<RequestStatus | ''>('pending');
  const [notes, setNotes] = useState<Record<number, string>>({});
  const list = useQuery({
    queryKey: ['admin-requests', status],
    queryFn: () => requestAPI.list(status || undefined),
  });
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-requests'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
    // 제보자가 같은 브라우저에서 '내 제보'를 다시 열 때 처리 결과가 바로 보이게 합니다.
    void queryClient.invalidateQueries({ queryKey: ['my-requests'] });
  };
  const review = useMutation({
    mutationFn: ({ id, action }: { id: number; action: 'approve' | 'reject' }) =>
      action === 'approve' ? requestAPI.approve(id, notes[id] ?? '') : requestAPI.reject(id, notes[id] ?? ''),
    onSuccess: (result, { action }) => {
      const created = 'createdProductId' in result.data ? result.data.createdProductId : null;
      toast.success(
        action === 'reject'
          ? '제보를 거절했습니다.'
          : created
            ? `승인했습니다. 숨김 상품 #${created}이 만들어졌으니 상품 탭에서 검수 후 노출하세요.`
            : '승인했습니다. 정정 내용은 상품 탭에서 직접 반영하세요.',
      );
      refresh();
    },
    onError: (error) => toast.error(messageOf(error)),
  });

  return (
    <Section aria-labelledby="requests-title">
      <h2 id="requests-title">사용자 제보</h2>
      <p className="help">
        새 상품 제보를 승인하면 "숨김" 상태의 직접 등록 상품이 생깁니다. 정정 요청은 확인 후 상품 탭에서 직접
        고치세요.
      </p>
      <select
        aria-label="처리 상태"
        value={status}
        onChange={(e) => setStatus(e.target.value as RequestStatus | '')}
      >
        <option value="pending">대기 중</option>
        <option value="approved">승인됨</option>
        <option value="rejected">거절됨</option>
        <option value="">전체</option>
      </select>
      {list.isLoading ? (
        <div className="loading">
          <ClipLoader color={colors.primary} size={32} />
        </div>
      ) : list.isError ? (
        <p className="error" role="alert">
          {messageOf(list.error)}
        </p>
      ) : list.data?.data.length === 0 ? (
        <p className="help" style={{ marginTop: '0.75rem' }}>
          해당하는 제보가 없습니다.
        </p>
      ) : (
        list.data?.data.map((r) => (
          <Item key={r.id} aria-label={`제보 ${r.id}`}>
            <div>
              <RequestStatusBadge status={r.status} />{' '}
              <strong>
                [{KIND_LABELS[r.kind]}] {r.bankName} · {r.productName}
              </strong>
            </div>
            <small>
              #{r.id} · {r.submitterName} · {new Date(r.createdAt).toLocaleString('ko-KR')}
              {r.saveTerm !== null && ` · ${r.saveTerm}개월`}
              {r.rate !== null && ` · 연 ${r.rate.toFixed(2)}%`}
              {r.productId !== null && ` · 상품 #${r.productId}`}
            </small>
            <div className="content">{r.content}</div>
            {r.status === 'pending' ? (
              <div className="actions">
                <input
                  aria-label={`제보 ${r.id} 처리 메모`}
                  placeholder="처리 메모 (제보자에게 보입니다, 선택)"
                  maxLength={500}
                  value={notes[r.id] ?? ''}
                  onChange={(e) => setNotes((current) => ({ ...current, [r.id]: e.target.value }))}
                />
                <button
                  type="button"
                  className="approve"
                  disabled={review.isPending}
                  onClick={() => review.mutate({ id: r.id, action: 'approve' })}
                >
                  승인
                </button>
                <button
                  type="button"
                  disabled={review.isPending}
                  onClick={() => review.mutate({ id: r.id, action: 'reject' })}
                >
                  거절
                </button>
              </div>
            ) : (
              r.adminNote && <small>처리 메모: {r.adminNote}</small>
            )}
          </Item>
        ))
      )}
    </Section>
  );
}
