import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { ClipLoader } from 'react-spinners';
import { toast } from 'react-toastify';
import { useAuth } from '../contexts/AuthContext';
import { userAPI } from '../services/userApi';
import { messageOf } from '../utils/errorMessage';
import { colors } from '../styles/theme';
import type { UserType } from '../types/auth';

const Section = styled.section`
  background: ${colors.white};
  border: 1px solid ${colors.border};
  border-radius: 16px;
  padding: 1.25rem;
  overflow-x: auto;

  h2 {
    font-size: 1.1rem;
    margin-bottom: 0.5rem;
  }

  p.help {
    color: ${colors.subText};
    font-size: 0.9rem;
    margin-bottom: 0.75rem;
  }

  table {
    width: 100%;
    min-width: 520px;
    border-collapse: collapse;
  }

  th,
  td {
    text-align: left;
    padding: 0.55rem 0.4rem;
    border-bottom: 1px solid ${colors.border};
    font-size: 0.9rem;
  }

  th {
    color: ${colors.subText};
    font-weight: 600;
  }

  td button {
    font-size: 0.82rem;
    border-radius: 8px;
  }
`;

const PROVIDER_LABELS: Record<string, string> = {
  email: '이메일',
  google: 'Google',
  'custom:naver': '네이버',
};

/** 회원 관리: 활성 회원 목록과 역할 변경 (8주차 AdminUsersPanel 방식) */
export default function AdminUsersPanel() {
  const { user: me, checkAuthStatus } = useAuth();
  const queryClient = useQueryClient();
  const users = useQuery({ queryKey: ['admin-users'], queryFn: userAPI.getAllUsers });
  const changeRole = useMutation({
    mutationFn: ({ id, userType }: { id: string; userType: UserType }) =>
      userAPI.changeUserType(id, userType),
    onSuccess: async ({ data }) => {
      toast.success(
        `${data.user.name}님을 ${data.user.userType === 'admin' ? '관리자' : '일반 사용자'}로 바꿨습니다.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      // 내 역할을 바꿨다면 메뉴·권한 화면에도 바로 반영합니다.
      if (data.user.id === me?.id) await checkAuthStatus();
    },
    onError: (error) => toast.error(messageOf(error)),
  });

  return (
    <Section aria-labelledby="users-title">
      <h2 id="users-title">회원 관리</h2>
      <p className="help">
        마지막 남은 관리자는 일반 사용자로 바꿀 수 없습니다. (서버 SQL 함수가 잠금으로 확인)
      </p>
      {users.isLoading ? (
        <div className="loading">
          <ClipLoader color={colors.primary} size={32} />
        </div>
      ) : users.isError ? (
        <p className="error" role="alert">
          {messageOf(users.error)}
        </p>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">이름</th>
              <th scope="col">이메일</th>
              <th scope="col">로그인</th>
              <th scope="col">가입일</th>
              <th scope="col">역할</th>
            </tr>
          </thead>
          <tbody>
            {users.data?.map((u) => (
              <tr key={u.id}>
                <td>
                  {u.name}
                  {u.id === me?.id && ' (나)'}
                </td>
                <td>{u.email || '-'}</td>
                <td>{PROVIDER_LABELS[u.provider] ?? u.provider}</td>
                <td>{new Date(u.createdAt).toLocaleDateString('ko-KR')}</td>
                <td>
                  {u.userType === 'admin' ? '관리자' : '사용자'}{' '}
                  <button
                    type="button"
                    disabled={changeRole.isPending}
                    onClick={() => {
                      const next: UserType = u.userType === 'admin' ? 'user' : 'admin';
                      const label = next === 'admin' ? '관리자로 지정' : '일반 사용자로 변경';
                      if (window.confirm(`${u.name}님을 ${label}할까요?`))
                        changeRole.mutate({ id: u.id, userType: next });
                    }}
                  >
                    {u.userType === 'admin' ? '일반 사용자로' : '관리자로'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Section>
  );
}
