import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { authConfigured } from '../config/supabase';
import AccountPanel from '../components/AccountPanel';
import SocialLoginButtons from '../components/SocialLoginButtons';
import { EMAIL_PATTERN } from '../utils/validation';
import type { Credentials } from '../types/auth';

export default function LoginPage() {
  const { login, loading, isAuthenticated, authError } = useAuth();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Credentials>();
  const [message, setMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const callbackError = search.get('error');
  // 보호 화면에서 넘어왔다면 로그인 후 그 화면으로 돌아갑니다.
  const from = (location.state as { from?: string } | null)?.from ?? '/my';

  if (loading) return <p className="loading">로그인 상태 확인 중...</p>;
  if (isAuthenticated && !callbackError) return <Navigate to={from} replace />;

  return (
    <AccountPanel>
      <h2>로그인</h2>
      <p>가입한 예·적금의 만기를 관리하려면 로그인하세요. 상품 비교는 로그인 없이 쓸 수 있어요.</p>
      {!authConfigured && (
        <p role="alert">Supabase 환경변수(VITE_SUPABASE_URL 등)를 설정한 뒤 다시 실행하세요.</p>
      )}
      {(message || callbackError || authError) && <p role="alert">{message || callbackError || authError}</p>}
      <form
        noValidate
        onSubmit={handleSubmit(async (input) => {
          setMessage('');
          const result = await login(input);
          if (result.success) navigate(from, { replace: true });
          else setMessage(result.message);
        })}
      >
        <label htmlFor="email">이메일</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          {...register('email', {
            required: '이메일을 입력해주세요.',
            pattern: { value: EMAIL_PATTERN, message: '올바른 이메일 형식이 아닙니다.' },
          })}
        />
        {errors.email && <p role="alert">{errors.email.message}</p>}
        <label htmlFor="password">비밀번호</label>
        <input
          id="password"
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          {...register('password', {
            required: '비밀번호를 입력해주세요.',
            minLength: { value: 6, message: '비밀번호는 최소 6자입니다.' },
          })}
        />
        <button
          type="button"
          className="ghost"
          aria-pressed={showPassword}
          onClick={() => setShowPassword(!showPassword)}
        >
          {showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
        </button>
        {errors.password && <p role="alert">{errors.password.message}</p>}
        <button className="primary" disabled={!authConfigured || isSubmitting}>
          {isSubmitting ? '확인 중...' : '로그인'}
        </button>
      </form>
      <p>
        계정이 없나요? <Link to="/register">이메일로 회원가입</Link>
      </p>
      <SocialLoginButtons />
    </AccountPanel>
  );
}
