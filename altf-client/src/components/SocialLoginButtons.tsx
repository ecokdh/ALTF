import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import styled from '@emotion/styled';
import { FcGoogle } from 'react-icons/fc';
import { SiNaver } from 'react-icons/si';
import { authAPIService } from '../services/authApi';
import { authConfigured } from '../config/supabase';
import { messageOf } from '../utils/errorMessage';
import { colors } from '../styles/theme';
import type { SocialProvider } from '../types/auth';

const Box = styled.section`
  border-top: 1px solid ${colors.border};
  margin-top: 1.25rem;
  padding-top: 1.25rem;
  display: grid;
  gap: 0.6rem;

  h3 {
    font-size: 0.9rem;
    color: ${colors.subText};
    text-align: center;
    font-weight: 600;
  }
`;

const SocialButton = styled.button<{ $variant: 'google' | 'naver' }>`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  padding: 0.75rem;
  border-radius: 10px;
  font-weight: 700;
  font-size: 0.95rem;
  border: 1px solid ${(p) => (p.$variant === 'google' ? colors.border : '#03C75A')};
  background: ${(p) => (p.$variant === 'google' ? colors.white : '#03C75A')};
  color: ${(p) => (p.$variant === 'google' ? colors.text : colors.white)};

  &:hover:not(:disabled) {
    background: ${(p) => (p.$variant === 'google' ? colors.background : '#02B350')};
  }

  svg {
    font-size: 1.1rem;
  }
`;

const BUTTONS = [
  { key: 'google', provider: 'google', label: 'Google로 계속하기', icon: <FcGoogle /> },
  { key: 'naver', provider: 'custom:naver', label: '네이버로 계속하기', icon: <SiNaver /> },
] as const;

/** Google·네이버 로그인 버튼. 서버가 알려 준 공급자 설정 상태에 따라 버튼을 켜거나 끕니다. */
export default function SocialLoginButtons() {
  const [redirecting, setRedirecting] = useState<SocialProvider | null>(null);
  const [message, setMessage] = useState('');
  const providers = useQuery({
    queryKey: ['auth-providers'],
    queryFn: authAPIService.getProviders,
    staleTime: 60_000,
    retry: false,
  });

  if (providers.isPending)
    return (
      <Box aria-label="소셜 로그인">
        <p role="status">소셜 로그인 설정을 확인하는 중...</p>
      </Box>
    );
  if (providers.isError) {
    return (
      <Box aria-label="소셜 로그인">
        <p role="alert">소셜 로그인 설정을 확인하지 못했습니다. 이메일 로그인은 계속 사용할 수 있습니다.</p>
        <button type="button" className="ghost" onClick={() => void providers.refetch()}>
          설정 다시 확인
        </button>
      </Box>
    );
  }

  return (
    <Box aria-label="소셜 로그인">
      <h3>또는 소셜 계정으로 계속하기</h3>
      {BUTTONS.map((item) => {
        const enabled = authConfigured && providers.data.data[item.key].enabled;
        return (
          <SocialButton
            key={item.key}
            type="button"
            $variant={item.key}
            disabled={!enabled || redirecting !== null}
            onClick={() => {
              setMessage('');
              setRedirecting(item.provider);
              void authAPIService.socialLogin(item.provider).catch((error: unknown) => {
                setMessage(messageOf(error));
                setRedirecting(null);
              });
            }}
          >
            {item.icon}
            {redirecting === item.provider ? '로그인 페이지로 이동 중...' : item.label}
            {!enabled && ' (준비 중)'}
          </SocialButton>
        );
      })}
      {message && <p role="alert">{message}</p>}
    </Box>
  );
}
