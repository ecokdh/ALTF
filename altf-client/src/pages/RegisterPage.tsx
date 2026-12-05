import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { authConfigured } from '../config/supabase';
import AccountPanel from '../components/AccountPanel';
import SocialLoginButtons from '../components/SocialLoginButtons';
import { EMAIL_PATTERN } from '../utils/validation';
import type { SignUpInput } from '../types/auth';

type RegisterForm = SignUpInput & { passwordConfirm: string };

export default function RegisterPage() {
  const { register: signUp, loading, isAuthenticated } = useAuth();
  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>();
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  if (loading) return <p className="loading">로그인 상태 확인 중...</p>;
  if (isAuthenticated) return <Navigate to="/my" replace />;
  if (done) {
    return (
      <AccountPanel>
        <h2>메일을 확인하세요</h2>
        <p>가입 확인 메일의 링크를 누르면 로그인됩니다. 메일이 보이지 않으면 스팸함도 확인하세요.</p>
        <Link to="/login">로그인 화면으로</Link>
      </AccountPanel>
    );
  }

  return (
    <AccountPanel>
      <h2>회원가입</h2>
      {!authConfigured && <p role="alert">Supabase 환경변수를 설정한 뒤 다시 실행하세요.</p>}
      {message && <p role="alert">{message}</p>}
      <form
        noValidate
        onSubmit={handleSubmit(async ({ name, email, password }) => {
          setMessage('');
          const result = await signUp({ name, email, password });
          if (!result.success) setMessage(result.message);
          else if (result.needsConfirmation) setDone(true);
          else navigate('/my', { replace: true });
        })}
      >
        <label htmlFor="name">이름</label>
        <input
          id="name"
          maxLength={80}
          autoComplete="name"
          {...register('name', {
            required: '이름을 입력해주세요.',
            validate: (value) => value.trim().length >= 2 || '이름은 최소 2자입니다.',
          })}
        />
        {errors.name && <p role="alert">{errors.name.message}</p>}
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
          autoComplete="new-password"
          {...register('password', {
            required: '비밀번호를 입력해주세요.',
            minLength: { value: 6, message: '비밀번호는 최소 6자입니다.' },
          })}
        />
        {errors.password && <p role="alert">{errors.password.message}</p>}
        <label htmlFor="passwordConfirm">비밀번호 확인</label>
        <input
          id="passwordConfirm"
          type={showPassword ? 'text' : 'password'}
          autoComplete="new-password"
          {...register('passwordConfirm', {
            required: '비밀번호 확인을 입력해주세요.',
            validate: (value) => value === getValues('password') || '비밀번호 확인이 일치하지 않습니다.',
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
        {errors.passwordConfirm && <p role="alert">{errors.passwordConfirm.message}</p>}
        <button className="primary" disabled={!authConfigured || isSubmitting}>
          {isSubmitting ? '가입 중...' : '가입하기'}
        </button>
      </form>
      <p>
        이미 계정이 있나요? <Link to="/login">로그인</Link>
      </p>
      <SocialLoginButtons />
    </AccountPanel>
  );
}
