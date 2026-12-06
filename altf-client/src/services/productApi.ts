import { hasApiServer, publicApi } from './http';
import { sampleBanks, sampleProductById, sampleProducts } from '../data/sampleProducts';
import { arrayOf, expectData, isFssSource, isPopularProduct, isProduct } from './validation';
import type { ApiResponse, EntityId, FssSource, PopularProduct, Product, ProductFilters } from '../types';

const isString = (value: unknown): value is string => typeof value === 'string';

// 서버가 없을 때(VITE_API_BASE_URL 미설정)는 같은 형식의 샘플 데이터를 돌려줍니다.
// 화면 코드는 데이터 출처를 몰라도 되도록 응답 형식({ data })을 똑같이 맞춥니다.
// 서버 응답은 금액 계산에 바로 쓰이므로 형식을 실행 시간에 검사합니다. (validation.ts)
export const productAPI = {
  getProducts: async (filters: ProductFilters = {}): Promise<ApiResponse<Product[]>> => {
    if (!hasApiServer) return { data: sampleProducts(filters) };
    // 빈 값은 쿼리에서 빼서 서버 검증(400)에 걸리지 않게 합니다.
    const params = Object.fromEntries(
      Object.entries(filters).filter(([, value]) => value !== undefined && value !== ''),
    );
    return expectData((await publicApi.get('/api/products', { params })).data, arrayOf(isProduct));
  },
  getBanks: async (): Promise<ApiResponse<string[]>> => {
    if (!hasApiServer) return { data: sampleBanks() };
    return expectData((await publicApi.get('/api/products/banks')).data, arrayOf(isString));
  },
  getProductById: async (id: EntityId): Promise<ApiResponse<Product>> => {
    if (!hasApiServer) return { data: sampleProductById(id) };
    return expectData((await publicApi.get(`/api/products/${id}`)).data, isProduct);
  },
  /** 내 상품에 많이 담긴 상품 (이용 통계). 서버가 없으면 통계도 없습니다. */
  getPopular: async (): Promise<ApiResponse<PopularProduct[]>> => {
    if (!hasApiServer) return { data: [] };
    return expectData((await publicApi.get('/api/products/popular')).data, arrayOf(isPopularProduct));
  },
  /** 금감원 공시 정보 상태와 출처 문구. 서버가 없으면 샘플 데이터이므로 null입니다. */
  getSource: async (): Promise<ApiResponse<FssSource | null>> => {
    if (!hasApiServer) return { data: null };
    return expectData((await publicApi.get('/api/products/source')).data, isFssSource);
  },
};

export default productAPI;
