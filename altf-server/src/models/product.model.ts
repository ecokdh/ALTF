import type { PreferentialConditionRow, ProductOptionRow, ProductRow } from "../types/database.types";
import type { PreferentialCondition, ProductData, ProductOption } from "../types/product.types";

const toRate = (value: number | string): number => Number(value);

export default class Product implements ProductData {
  id: number;
  productType: ProductData["productType"];
  source: ProductData["source"];
  bankName: string;
  productName: string;
  joinWay: string[];
  joinMember: string;
  joinDeny: ProductData["joinDeny"];
  specialCondition: string;
  maturityInterest: string;
  etcNote: string;
  maxLimit: number | null;
  disclosureMonth: string;
  syncedAt: string | null;
  isPublished: boolean;
  options: ProductOption[];
  conditions: PreferentialCondition[];

  constructor(data: ProductData) {
    this.id = data.id;
    this.productType = data.productType;
    this.source = data.source;
    this.bankName = data.bankName;
    this.productName = data.productName;
    this.joinWay = [...data.joinWay];
    this.joinMember = data.joinMember;
    this.joinDeny = data.joinDeny;
    this.specialCondition = data.specialCondition;
    this.maturityInterest = data.maturityInterest;
    this.etcNote = data.etcNote;
    this.maxLimit = data.maxLimit;
    this.disclosureMonth = data.disclosureMonth;
    this.syncedAt = data.syncedAt;
    this.isPublished = data.isPublished;
    this.options = data.options.map((option) => ({ ...option }));
    this.conditions = data.conditions.map((condition) => ({ ...condition }));
  }

  /** 기간 필터: 해당 개월 수 옵션이 있는 상품만 남깁니다. */
  hasTerm(term: number): boolean {
    return this.options.some((option) => option.saveTerm === term);
  }

  /** DB 행(snake_case) → API 응답(camelCase) */
  static fromDatabase(
    row: ProductRow,
    options: ProductOptionRow[] = [],
    conditions: PreferentialConditionRow[] = [],
  ): Product {
    return new Product({
      id: Number(row.id),
      productType: row.product_type,
      source: row.source,
      bankName: row.bank_name,
      productName: row.product_name,
      // 공시 API는 "인터넷,스마트폰,영업점"처럼 쉼표로 이어 보냅니다.
      joinWay: row.join_way
        .split(",")
        .map((way) => way.trim())
        .filter(Boolean),
      joinMember: row.join_member,
      joinDeny: row.join_deny,
      specialCondition: row.special_condition,
      maturityInterest: row.maturity_interest,
      etcNote: row.etc_note,
      maxLimit: row.max_limit === null ? null : Number(row.max_limit),
      disclosureMonth: row.disclosure_month,
      syncedAt: row.synced_at,
      isPublished: row.is_published,
      options: options
        .map((option) => ({
          saveTerm: Number(option.save_term),
          interestType: option.interest_type,
          reserveType: option.reserve_type,
          baseRate: option.base_rate === null ? null : toRate(option.base_rate),
          maxRate: toRate(option.max_rate),
        }))
        .sort((a, b) => a.saveTerm - b.saveTerm || a.interestType.localeCompare(b.interestType)),
      conditions: [...conditions]
        .sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
        .map((condition) => ({
          id: Number(condition.id),
          label: condition.label,
          rate: toRate(condition.rate),
        })),
    });
  }
}
