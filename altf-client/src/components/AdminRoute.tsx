import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import ProtectedRoute from './ProtectedRoute';
import AccountPanel from './AccountPanel';

export default function AdminRoute({ children }: { children: ReactNode }) {
  const { isAdmin } = useAuth();
  return (
    <ProtectedRoute>
      {isAdmin() ? (
        children
      ) : (
        <AccountPanel>
          <h2>관리자 권한이 필요합니다.</h2>
          <p>관리자 지정은 서버에서 npm run change-user-type 명령으로 합니다.</p>
          <Link to="/my">내 상품으로 돌아가기</Link>
        </AccountPanel>
      )}
    </ProtectedRoute>
  );
}
