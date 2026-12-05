import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ClipLoader } from 'react-spinners';
import { useAuth } from '../contexts/AuthContext';
import { colors } from '../styles/theme';

export default function ProtectedRoute({ children }: { children: ReactNode }) {
  const { loading, isAuthenticated } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="loading" role="status">
        <ClipLoader color={colors.primary} size={36} />
        <p>로그인 상태를 확인하고 있습니다...</p>
      </div>
    );
  }
  // 로그인 후 원래 보려던 화면(쿼리 포함)으로 돌아가도록 위치를 넘깁니다.
  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  // 화면 이동을 제어할 뿐입니다. 실제 권한은 각 API가 다시 검사합니다.
  return children;
}
