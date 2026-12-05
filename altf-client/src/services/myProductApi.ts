import { authApi } from './http';
import { arrayOf, expectData, isMyProduct } from './validation';
import type { ApiResponse, MyProduct, MyProductInput } from '../types';

// 내 상품은 로그인 사용자 것만 다루므로 토큰을 붙이는 authApi를 사용합니다.
export const myProductAPI = {
  list: async (): Promise<ApiResponse<MyProduct[]>> =>
    expectData((await authApi.get('/api/my-products')).data, arrayOf(isMyProduct)),
  create: async (payload: MyProductInput): Promise<ApiResponse<MyProduct>> =>
    expectData((await authApi.post('/api/my-products', payload)).data, isMyProduct),
  update: async (id: number, payload: MyProductInput): Promise<ApiResponse<MyProduct>> =>
    expectData((await authApi.put(`/api/my-products/${id}`, payload)).data, isMyProduct),
  // 204 응답에는 JSON 본문이 없습니다. HTTP 상태만 반환합니다.
  remove: async (id: number): Promise<number> => (await authApi.delete(`/api/my-products/${id}`)).status,
};
export default myProductAPI;
