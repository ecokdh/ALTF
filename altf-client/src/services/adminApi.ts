import { authApi } from './http';
import { arrayOf, expectData, isAdminProduct } from './validation';
import type { AdminProduct, ApiResponse, ConditionBatchStatus, ProductOption, ProductType } from '../types';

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
export interface ConditionSuggestion {
  productId: number;
  conditions: ConditionInput[];
  /** 숫자가 없거나 애매해서 AI가 뺀 항목 */
  skipped: string[];
  /** 원문이 밝힌 우대금리 합계 상한 (%p) */
  maxTotal: number | null;
  exceedsMax: boolean;
  model: string;
}

export const adminAPI = {
  getProducts: async (): Promise<ApiResponse<AdminProduct[]>> =>
    expectData((await authApi.get('/api/admin/products')).data, arrayOf(isAdminProduct)),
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
  /** AI가 우대조건 원문을 읽고 만든 초안 (저장하지 않음 · 관리자가 검토 후 저장) */
  suggestConditions: async (id: number): Promise<ApiResponse<ConditionSuggestion>> =>
    (await authApi.post(`/api/admin/products/${id}/conditions/suggest`, {}, { timeout: 90000 })).data,
  // 우대조건 AI 일괄 정리: 아직 정리되지 않은 상품만 서버가 백그라운드로 돌립니다.
  getConditionBatch: async (): Promise<ApiResponse<ConditionBatchStatus>> =>
    (await authApi.get('/api/admin/conditions/ai-fill')).data,
  startConditionBatch: async (): Promise<ApiResponse<ConditionBatchStatus>> =>
    (await authApi.post('/api/admin/conditions/ai-fill', {})).data,
  // 1시간을 기다리지 않고 금감원에서 지금 다시 받습니다. (DB에는 공시 내용을 저장하지 않음)
  refreshFss: async (): Promise<
    ApiResponse<{ deposit: number; savings: number; fetchedAt: string | null }>
  > => (await authApi.post('/api/admin/fss/refresh', {}, { timeout: 60000 })).data,
};
export default adminAPI;
