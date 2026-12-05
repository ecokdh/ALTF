import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
/** 브라우저용 공개 키(Publishable key)만 사용합니다. Secret key는 절대 VITE_*에 넣지 않습니다. */
export const authConfigured = Boolean(
  url && key && !url.includes('your-project') && !key.includes('replace_with'),
);
export const supabase = authConfigured
  ? createClient(url, key, {
      auth: {
        // [이론: 세션·보관] 새로고침 뒤 로그인 상태를 복원하려고 브라우저 저장소에 보관합니다.
        persistSession: true,
        // [이론: 갱신] 만료 전에 새 액세스 토큰을 요청합니다.
        autoRefreshToken: true,
        // /auth/callback에서는 AuthCallbackHandler가 일회용 코드를 한 번만 교환합니다.
        detectSessionInUrl: window.location.pathname !== '/auth/callback',
        flowType: 'pkce',
      },
    })
  : null;

export function requireSupabase() {
  if (!supabase) throw new Error('Supabase 환경변수를 확인하고 Vite를 다시 시작하세요.');
  return supabase;
}
