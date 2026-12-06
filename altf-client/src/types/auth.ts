export type UserType = 'user' | 'admin';
/** Supabase Auth 공급자 이름. 네이버는 OIDC Custom Provider로 등록합니다. */
export type SocialProvider = 'google' | 'custom:naver';
/** 서버(/api/auth/me)가 토큰을 검증한 뒤 돌려주는 앱 프로필 */
export interface AppUser {
  id: string;
  email: string;
  name: string;
  /** 소셜 로그인 프로필 사진 URL (없으면 빈 문자열) */
  avatar: string;
  provider: string;
  userType: UserType;
  isActive: boolean;
  /** 만기 알림 메일 수신 동의 (기본 꺼짐) */
  emailAlerts: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface Credentials {
  email: string;
  password: string;
}
export interface SignUpInput extends Credentials {
  name: string;
}
export interface AuthResult {
  success: boolean;
  message: string;
  needsConfirmation?: boolean;
}
/** 서버 /api/auth/providers 응답: 로그인 방식별 사용 가능 여부만 담습니다. */
export interface ProviderState {
  email: { provider: 'email'; enabled: boolean };
  google: { provider: 'google'; enabled: boolean };
  naver: { provider: 'custom:naver'; enabled: boolean };
}
