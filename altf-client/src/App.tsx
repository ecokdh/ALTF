import { HashRouter, Link, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './App.css';

// Auth
import { AuthProvider } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import AdminRoute from './components/AdminRoute';
import AuthCallbackHandler from './components/AuthCallbackHandler';

// Pages
import HomePage from './pages/HomePage';
import ComparePage from './pages/ComparePage';
import ProductDetailPage from './pages/ProductDetailPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import MyProductsPage from './pages/MyProductsPage';
import AdminPage from './pages/AdminPage';
import AccountPage from './pages/AccountPage';
import RequestsPage from './pages/RequestsPage';
import AboutPage from './pages/AboutPage';

// Components
import Header from './components/Header';
import MaturityAlertBar from './components/MaturityAlertBar';
import VisitTracker from './components/VisitTracker';
import DataSourceNote from './components/DataSourceNote';
import NotFound from './components/NotFound';

// Styles
import GlobalStyles from './styles/GlobalStyles';

// React Query Client: 서버가 금감원 공시를 1시간 단위로 받아 오므로 5분 캐시면 충분합니다.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,
      retry: 1,
    },
  },
});

function App() {
  // 가입 확인 메일(·소셜 로그인)은 해시 없는 /auth/callback으로 돌아오므로 HashRouter보다 먼저 처리합니다.
  if (window.location.pathname === '/auth/callback') return <AuthCallbackHandler />;
  return (
    // AuthProvider가 조회 캐시를 사용하므로 QueryClientProvider 안에 배치합니다.
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <HashRouter>
          <GlobalStyles />
          <div className="app">
            <Header />
            <MaturityAlertBar />
            <VisitTracker />
            <main className="main-content">
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/compare" element={<ComparePage />} />
                <Route path="/products/:id" element={<ProductDetailPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route
                  path="/my"
                  element={
                    <ProtectedRoute>
                      <MyProductsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin"
                  element={
                    <AdminRoute>
                      <AdminPage />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/account"
                  element={
                    <ProtectedRoute>
                      <AccountPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/requests"
                  element={
                    <ProtectedRoute>
                      <RequestsPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/about" element={<AboutPage />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </main>
            <footer className="footer">
              <p>© 2026 ALTF · 예·적금 세후 비교 정보 제공 서비스</p>
              <DataSourceNote />
              <p className="footer-note">
                ALTF는 상품을 추천·중개하지 않으며, 실제 금리·조건은 가입 전 은행에서 확인하세요.
              </p>
              <p className="footer-note">
                <Link to="/about" style={{ textDecoration: 'underline' }}>
                  서비스 소개·유의사항
                </Link>{' '}
                ·{' '}
                <Link to="/requests" style={{ textDecoration: 'underline' }}>
                  제보·정정 요청
                </Link>
              </p>
            </footer>
          </div>
          <ToastContainer position="bottom-right" autoClose={3000} theme="light" />
        </HashRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
