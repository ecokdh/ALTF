// DB 열 이름은 snake_case, HTTP 응답은 camelCase를 사용합니다. (변환은 models/에서)
// numeric 열은 드라이버에 따라 문자열로 올 수 있어 number | string으로 받고 모델에서 Number()로 바꿉니다.
export type Numeric = number | string;
export type Json = string | number | boolean | null | { [key: string]: Json } | Json[];

export type ProductType = "deposit" | "savings";
export type ProductSource = "fss" | "manual";

export type ProductRow = {
  id: number;
  product_type: ProductType;
  source: ProductSource;
  fin_co_no: string;
  fin_prdt_cd: string;
  bank_name: string;
  product_name: string;
  join_way: string;
  join_member: string;
  join_deny: "1" | "2" | "3";
  special_condition: string;
  maturity_interest: string;
  etc_note: string;
  max_limit: number | null;
  disclosure_month: string;
  is_published: boolean;
  synced_at: string | null;
  created_at: string;
  updated_at: string;
};
export type ProductInsert = Pick<
  ProductRow,
  "product_type" | "fin_co_no" | "fin_prdt_cd" | "bank_name" | "product_name"
> &
  Partial<Omit<ProductRow, "id" | "created_at" | "updated_at">>;

export type ProductOptionRow = {
  id: number;
  product_id: number;
  save_term: number;
  interest_type: "S" | "M";
  reserve_type: "" | "S" | "F";
  base_rate: Numeric | null;
  max_rate: Numeric;
};
export type ProductOptionInsert = Omit<ProductOptionRow, "id">;

export type PreferentialConditionRow = {
  id: number;
  product_id: number;
  label: string;
  rate: Numeric;
  sort_order: number;
  created_at: string;
};
export type PreferentialConditionInsert = Pick<PreferentialConditionRow, "product_id" | "label" | "rate"> &
  Partial<Pick<PreferentialConditionRow, "sort_order">>;

export type UserType = "user" | "admin";
export type ProfileRow = {
  id: string;
  email: string;
  name: string;
  avatar: string;
  provider: string;
  user_type: UserType;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};
export type ProfileInsert = Pick<ProfileRow, "id" | "name"> & Partial<Omit<ProfileRow, "id" | "name">>;

export type TaxType = "normal" | "preferential" | "taxFree";
export type MyProductRow = {
  id: number;
  user_id: string;
  product_id: number | null;
  product_type: ProductType;
  bank_name: string;
  product_name: string;
  amount: number;
  applied_rate: Numeric;
  months: number;
  interest_type: "S" | "M";
  tax_type: TaxType;
  start_date: string;
  memo: string;
  created_at: string;
  updated_at: string;
};
export type MyProductInsert = Omit<MyProductRow, "id" | "created_at" | "updated_at">;

export type RequestKind = "new" | "correction";
export type RequestStatus = "pending" | "approved" | "rejected";
export type ProductRequestRow = {
  id: number;
  kind: RequestKind;
  product_id: number | null;
  product_type: ProductType;
  bank_name: string;
  product_name: string;
  save_term: number | null;
  rate: Numeric | null;
  content: string;
  submitter_id: string;
  status: RequestStatus;
  admin_note: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_product_id: number | null;
  created_at: string;
  updated_at: string;
};
export type ProductRequestInsert = Pick<
  ProductRequestRow,
  | "kind"
  | "product_id"
  | "product_type"
  | "bank_name"
  | "product_name"
  | "save_term"
  | "rate"
  | "content"
  | "submitter_id"
>;

export type EventType = "visit" | "compare_run" | "product_register";
export type AppEventRow = {
  id: number;
  event_type: EventType;
  visitor_id: string;
  created_at: string;
};
export type AppEventInsert = Pick<AppEventRow, "event_type" | "visitor_id">;

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};
export interface Database {
  public: {
    Tables: {
      products: Table<ProductRow, ProductInsert>;
      product_options: Table<ProductOptionRow, ProductOptionInsert>;
      preferential_conditions: Table<PreferentialConditionRow, PreferentialConditionInsert>;
      profiles: Table<ProfileRow, ProfileInsert>;
      my_products: Table<MyProductRow, MyProductInsert>;
      product_requests: Table<ProductRequestRow, ProductRequestInsert, Partial<ProductRequestRow>>;
      app_events: Table<AppEventRow, AppEventInsert>;
    };
    Views: Record<never, never>;
    Functions: {
      altf_sync_fss_products: {
        Args: { p_products: Json };
        Returns: number;
      };
      altf_save_manual_product: {
        Args: { p_id: number | null; p_product: Json };
        Returns: number;
      };
      altf_replace_conditions: {
        Args: { p_product_id: number; p_conditions: Json };
        Returns: number;
      };
      set_altf_user_type: {
        Args: { p_user_id: string; p_user_type: UserType };
        Returns: ProfileRow[];
      };
      deactivate_altf_account: {
        Args: { p_user_id: string };
        Returns: undefined;
      };
      altf_approve_request: {
        Args: { p_request_id: number; p_reviewer_id: string; p_note: string };
        Returns: number | null;
      };
      altf_kpi: {
        Args: { p_days: number };
        Returns: {
          visitors: number;
          compare_visitors: number;
          register_visitors: number;
          previous_visitors: number;
          returning_visitors: number;
        }[];
      };
      altf_popular_products: {
        Args: { p_limit: number };
        Returns: { product_id: number; holders: number }[];
      };
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
}
