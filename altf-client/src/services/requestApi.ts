import { authApi } from './http';
import { arrayOf, expectData, isProductRequest } from './validation';
import type { ApiResponse, ProductRequest, ProductRequestInput, RequestStatus } from '../types';

// 상품 제보·정정 요청: 사용자는 보내고 자기 제보를 보며, 관리자는 승인·거절합니다.
export const requestAPI = {
  create: async (payload: ProductRequestInput): Promise<ApiResponse<ProductRequest>> =>
    expectData((await authApi.post('/api/requests', payload)).data, isProductRequest),
  mine: async (): Promise<ApiResponse<ProductRequest[]>> =>
    expectData((await authApi.get('/api/requests/mine')).data, arrayOf(isProductRequest)),
  list: async (status?: RequestStatus): Promise<ApiResponse<ProductRequest[]>> =>
    expectData(
      (await authApi.get('/api/requests', { params: status ? { status } : {} })).data,
      arrayOf(isProductRequest),
    ),
  approve: async (id: number, note: string) =>
    (
      await authApi.post<{ data: { id: number; createdProductId: number | null } }>(
        `/api/requests/${id}/approve`,
        { note },
      )
    ).data,
  reject: async (id: number, note: string) =>
    (await authApi.post<{ data: { id: number } }>(`/api/requests/${id}/reject`, { note })).data,
};
export default requestAPI;
