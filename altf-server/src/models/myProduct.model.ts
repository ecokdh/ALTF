import type { MyProductRow, ProductType, TaxType } from "../types/database.types";

export interface MyProductData {
  id: number;
  productId: number | null;
  productType: ProductType;
  bankName: string;
  productName: string;
  /** 예금: 예치금 / 적금: 월 납입액 */
  amount: number;
  appliedRate: number;
  months: number;
  interestType: "S" | "M";
  taxType: TaxType;
  startDate: string;
  maturityDate: string;
  memo: string;
  createdAt: string;
}

/**
 * 가입일 + n개월 = 만기일 (YYYY-MM-DD). 1월 31일 + 1개월처럼 그 달에 없는 날은 말일로 맞춥니다.
 * 시간대 영향을 받지 않도록 UTC 날짜로만 계산합니다.
 */
export function addMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  return target.toISOString().slice(0, 10);
}

export default class MyProduct implements MyProductData {
  id!: number;
  productId!: number | null;
  productType!: ProductType;
  bankName!: string;
  productName!: string;
  amount!: number;
  appliedRate!: number;
  months!: number;
  interestType!: "S" | "M";
  taxType!: TaxType;
  startDate!: string;
  maturityDate!: string;
  memo!: string;
  createdAt!: string;

  constructor(data: MyProductData) {
    Object.assign(this, data);
  }

  /** DB 행(snake_case) → API 응답(camelCase). 만기일은 저장하지 않고 가입일·기간으로 계산합니다. */
  static fromDatabase(row: MyProductRow): MyProduct {
    const startDate = String(row.start_date).slice(0, 10);
    return new MyProduct({
      id: Number(row.id),
      productId: row.product_id === null ? null : Number(row.product_id),
      productType: row.product_type,
      bankName: row.bank_name,
      productName: row.product_name,
      amount: Number(row.amount),
      appliedRate: Number(row.applied_rate),
      months: Number(row.months),
      interestType: row.interest_type,
      taxType: row.tax_type,
      startDate,
      maturityDate: addMonths(startDate, Number(row.months)),
      memo: row.memo,
      createdAt: row.created_at,
    });
  }
}
