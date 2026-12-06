import type { ProductSource, ProductType } from "./database.types";

// API 응답 형식 (camelCase). 클라이언트의 types/와 같은 모양을 유지합니다.
export interface ProductOption {
  saveTerm: number;
  interestType: "S" | "M";
  reserveType: "" | "S" | "F";
  baseRate: number | null;
  maxRate: number;
}

export interface PreferentialCondition {
  id: number;
  label: string;
  rate: number;
}

export interface ProductData {
  id: number;
  productType: ProductType;
  source: ProductSource;
  bankName: string;
  productName: string;
  joinWay: string[];
  joinMember: string;
  joinDeny: "1" | "2" | "3";
  specialCondition: string;
  maturityInterest: string;
  etcNote: string;
  maxLimit: number | null;
  disclosureMonth: string;
  syncedAt: string | null;
  /** 관리자 검수 후 노출 여부 (공개 API는 true인 상품만 돌려줍니다) */
  isPublished: boolean;
  options: ProductOption[];
  conditions: PreferentialCondition[];
}

export interface ProductFilters {
  type?: ProductType;
  term?: number;
  bank?: string;
}

// 금감원 API 응답을 정규화한 공시 상품 (서버 메모리에만 잠깐 두고 DB에는 저장하지 않음)
export interface FssProductInput {
  productType: ProductType;
  finCoNo: string;
  finPrdtCd: string;
  bankName: string;
  productName: string;
  joinWay: string;
  joinMember: string;
  joinDeny: "1" | "2" | "3";
  specialCondition: string;
  maturityInterest: string;
  etcNote: string;
  maxLimit: number | null;
  disclosureMonth: string;
  options: ProductOption[];
}

/** 공시 상품의 우리 쪽 정보 (altf_fss_registry 결과의 원소) */
export interface FssRegistryEntry {
  id: number;
  productType: ProductType;
  finCoNo: string;
  finPrdtCd: string;
  isPublished: boolean;
  conditions: PreferentialCondition[];
}
