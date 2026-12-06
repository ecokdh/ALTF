import { authApi } from './http';
import { requireSupabase } from '../config/supabase';
import { arrayOf, expectData, isAppUser, isRecord } from './validation';
import type { AppUser, UserType } from '../types/auth';

const userBody = (body: unknown): { data: { user: AppUser } } => {
  const data = isRecord(body) ? body.data : undefined;
  return { data: { user: expectData({ data: isRecord(data) ? data.user : undefined }, isAppUser).data } };
};

// 내 정보(로그인 사용자)와 회원 관리(관리자) API
export const userAPI = {
  updateProfile: async (payload: { name?: string; avatar?: string; emailAlerts?: boolean }) =>
    userBody((await authApi.put('/api/users/profile', payload)).data),
  /** 만기 알림 메일이 실제로 오는지 지금 바로 한 통 받아 봅니다. (10분에 한 번) */
  sendTestAlert: async (): Promise<{ to: string; items: number }> => {
    const body: unknown = (await authApi.post('/api/users/alerts/test', {})).data;
    const data = isRecord(body) ? body.data : undefined;
    if (!isRecord(data) || typeof data.to !== 'string' || typeof data.items !== 'number')
      throw new Error('서버 응답 형식이 올바르지 않습니다.');
    return { to: data.to, items: data.items };
  },
  /** 비밀번호 변경은 Supabase Auth가 직접 처리합니다. (현재 비밀번호 확인 포함) */
  changePassword: async (currentPassword: string, password: string) => {
    const { error } = await requireSupabase().auth.updateUser({
      current_password: currentPassword,
      password,
    });
    if (error) throw error;
  },
  deactivate: async (): Promise<number> => (await authApi.delete('/api/users/account')).status,
  getAllUsers: async (): Promise<AppUser[]> => {
    const body: unknown = (await authApi.get('/api/users/all')).data;
    const data = isRecord(body) && isRecord(body.data) ? body.data.users : undefined;
    return expectData({ data }, arrayOf(isAppUser)).data;
  },
  changeUserType: async (id: string, userType: UserType) =>
    userBody((await authApi.put(`/api/users/${id}/type`, { userType })).data),
};
export default userAPI;
