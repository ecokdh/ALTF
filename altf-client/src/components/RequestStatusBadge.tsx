import styled from '@emotion/styled';
import { colors } from '../styles/theme';
import type { RequestStatus } from '../types';

const LABELS: Record<RequestStatus, string> = { pending: '검토 중', approved: '반영됨', rejected: '반려' };

const Badge = styled.span<{ $status: RequestStatus }>`
  font-size: 0.75rem;
  font-weight: 700;
  padding: 0.15rem 0.5rem;
  border-radius: 6px;
  background: ${(p) =>
    p.$status === 'approved' ? '#E5F8EF' : p.$status === 'rejected' ? '#FFEEEE' : colors.primaryLight};
  color: ${(p) =>
    p.$status === 'approved' ? colors.success : p.$status === 'rejected' ? colors.danger : colors.primary};
`;

export default function RequestStatusBadge({ status }: { status: RequestStatus }) {
  return <Badge $status={status}>{LABELS[status]}</Badge>;
}
