import type { ProductRequestRow, ProductType, RequestKind, RequestStatus } from "../types/database.types";

export interface ProductRequestData {
  id: number;
  kind: RequestKind;
  productId: number | null;
  productType: ProductType;
  bankName: string;
  productName: string;
  saveTerm: number | null;
  rate: number | null;
  content: string;
  status: RequestStatus;
  adminNote: string;
  reviewedAt: string | null;
  createdProductId: number | null;
  createdAt: string;
  /** 관리자 목록에서만 채웁니다. (제보한 사람 이름) */
  submitterName?: string;
}

export default class ProductRequest implements ProductRequestData {
  id!: number;
  kind!: RequestKind;
  productId!: number | null;
  productType!: ProductType;
  bankName!: string;
  productName!: string;
  saveTerm!: number | null;
  rate!: number | null;
  content!: string;
  status!: RequestStatus;
  adminNote!: string;
  reviewedAt!: string | null;
  createdProductId!: number | null;
  createdAt!: string;
  submitterName?: string;

  constructor(data: ProductRequestData) {
    Object.assign(this, data);
  }

  /** DB 행(snake_case) → API 응답(camelCase). 제보자 id·검토자 id는 응답에 넣지 않습니다. */
  static fromDatabase(row: ProductRequestRow, submitterName?: string): ProductRequest {
    return new ProductRequest({
      id: Number(row.id),
      kind: row.kind,
      productId: row.product_id === null ? null : Number(row.product_id),
      productType: row.product_type,
      bankName: row.bank_name,
      productName: row.product_name,
      saveTerm: row.save_term === null ? null : Number(row.save_term),
      rate: row.rate === null ? null : Number(row.rate),
      content: row.content,
      status: row.status,
      adminNote: row.admin_note,
      reviewedAt: row.reviewed_at,
      createdProductId: row.created_product_id === null ? null : Number(row.created_product_id),
      createdAt: row.created_at,
      ...(submitterName !== undefined && { submitterName }),
    });
  }
}
