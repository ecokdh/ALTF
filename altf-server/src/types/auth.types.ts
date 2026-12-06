import type { ProfileRow } from "./database.types";

// DB 프로필(snake_case) → API 응답(camelCase)
export function profileResponse(row: ProfileRow) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    avatar: row.avatar,
    provider: row.provider,
    userType: row.user_type,
    isActive: row.is_active,
    // 예전 스키마(열 없음)에서도 동작하도록 값이 없으면 꺼진 것으로 봅니다.
    emailAlerts: row.email_alerts === true,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
export type AppUser = ReturnType<typeof profileResponse>;

declare global {
  namespace Express {
    interface Request {
      /** isAuthenticated가 토큰을 검증한 뒤 채우는 로그인 사용자 */
      auth?: AppUser;
    }
  }
}
