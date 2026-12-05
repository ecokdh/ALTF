import { authApi, publicApi } from './http';
import { requireSupabase } from '../config/supabase';
import { expectData, isAppUser, isRecord } from './validation';
import type { ApiResponse } from '../types';
import type { AppUser, Credentials, ProviderState, SignUpInput, SocialProvider } from '../types/auth';

// 가입·로그인·로그아웃은 Supabase Auth SDK가, 앱 프로필 확인은 Express 서버가 담당합니다.
export const authAPIService = {
  register: async ({ email, password, name }: SignUpInput) => {
    const { data, error } = await requireSupabase().auth.signUp({
      email: email.trim(),
      password,
      // 가입 확인 메일의 링크는 /auth/callback으로 돌아와 일회용 코드를 세션으로 바꿉니다.
      options: { data: { name: name.trim() }, emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw error;
    return data;
  },
  login: async ({ email, password }: Credentials) => {
    // [이론: 계정·인증] 비밀번호 해시·솔트 저장과 대조는 Supabase Auth가 담당합니다.
    const { data, error } = await requireSupabase().auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;
    return data;
  },
  logout: async () => {
    // 이 브라우저의 세션만 정리합니다. 이미 발급된 액세스 토큰은 만료 전까지 유효할 수 있습니다.
    const { error } = await requireSupabase().auth.signOut({ scope: 'local' });
    if (error) throw error;
  },
  // Axios 응답의 .data는 서버 응답 본문({ data: { user } })입니다.
  getCurrentUser: async (): Promise<ApiResponse<{ user: AppUser }>> => {
    const body: unknown = (await authApi.get('/api/auth/me')).data;
    const user = isRecord(body) && isRecord(body.data) ? body.data.user : undefined;
    return { data: { user: expectData({ data: user }, isAppUser).data } };
  },
  // 로그인 화면이 Google·네이버 버튼을 켤지 정하도록 서버가 공급자 사용 가능 여부를 알려 줍니다.
  getProviders: async () => (await publicApi.get<ApiResponse<ProviderState>>('/api/auth/providers')).data,
  socialLogin: async (provider: SocialProvider) => {
    // 공급자 로그인 화면으로 이동했다가 /auth/callback?code=...로 돌아와 PKCE 코드를 세션으로 교환합니다.
    const { error } = await requireSupabase().auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw error;
  },
};
