import { authApi } from './http';
import { arrayOf, expectData, isProduct } from './validation';
import type { ApiResponse, Product, ProductOption, ProductType } from '../types';

export interface Kpi {
  days: number;
  counts: {
    visitors: number;
    compareVisitors: number;
    registerVisitors: number;
    previousVisitors: number;
    returningVisitors: number;
  };
  /** 백분율. 분모가 0이면 null */
  rates: { compareRate: number | null; registerRate: number | null; returnRate: number | null };
  targets: { compareRate: number; registerRate: number; returnRate: number };
}

export interface ConditionInput {
  label: string;
  rate: number;
}

/** 직접 등록(정책) 상품 저장 요청 본문 */
export interface ManualProductInput {
  productType: ProductType;
  bankName: string;
  productName: string;
  joinWay: string;
  joinMember: string;
  joinDeny: '1' | '2' | '3';
  specialCondition: string;
  maturityInterest: string;
  etcNote: string;
  maxLimit: number | null;
  options: ProductOption[];
  conditions: ConditionInput[];
}

// 관리자 API: 서버가 토큰을 검증하고 관리자 여부(403)를 다시 확인합니다.
export const adminAPI = {
  getProducts: async (): Promise<ApiResponse<Product[]>> =>
    expectData((await authApi.get('/api/admin/products')).data, arrayOf(isProduct)),
  createProduct: async (payload: ManualProductInput): Promise<ApiResponse<{ id: number }>> =>
    (await authApi.post('/api/admin/products', payload)).data,
  updateProduct: async (id: number, payload: ManualProductInput): Promise<ApiResponse<{ id: number }>> =>
    (await authApi.put(`/api/admin/products/${id}`, payload)).data,
  deleteProduct: async (id: number): Promise<number> =>
    (await authApi.delete(`/api/admin/products/${id}`)).status,
  setPublished: async (
    id: number,
    isPublished: boolean,
  ): Promise<ApiResponse<{ id: number; isPublished: boolean }>> =>
    (await authApi.patch(`/api/admin/products/${id}/publish`, { isPublished })).data,
  replaceConditions: async (
    id: number,
    conditions: ConditionInput[],
  ): Promise<ApiResponse<{ saved: number }>> =>
    (await authApi.put(`/api/admin/products/${id}/conditions`, { conditions })).data,
  // 이용 지표(원페이저 07 KPI): 최근 days일 기준
  getKpi: async (days: number): Promise<ApiResponse<Kpi>> =>
    (await authApi.get('/api/admin/kpi', { params: { days } })).data,
  // 금감원 API를 여러 페이지 받아오므로 시간이 걸릴 수 있습니다.
  sync: async (type?: ProductType): Promise<ApiResponse<Partial<Record<ProductType, number>>>> =>
    (await authApi.post('/api/admin/sync', type ? { type } : {}, { timeout: 120000 })).data,
};
export default adminAPI;
