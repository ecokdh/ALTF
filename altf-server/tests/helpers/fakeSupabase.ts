// Supabase 자격증명 없이 서비스 로직을 검사하기 위한 가짜 클라이언트입니다.
// select·insert·update·delete와 eq·in 필터, single·maybeSingle을 메모리 배열로 흉내 냅니다.
// 실제 PostgreSQL 스키마·트랜잭션은 tests/schema.postgres.ts에서 따로 검증합니다.
type Row = Record<string, unknown>;
type Filter = (row: Row) => boolean;
type Mode = "select" | "insert" | "update" | "delete" | "upsert";
// insert 때 실제 DB가 채워 주는 기본값 (schema.sql의 default)
const DEFAULTS: Record<string, Row> = {
  product_requests: {
    status: "pending",
    admin_note: "",
    reviewed_by: null,
    reviewed_at: null,
    created_product_id: null,
  },
  my_products: { memo: "" },
};

export function createFakeSupabase(tables: Record<string, Row[]>) {
  const rpc = jest.fn(async (name: string, args: Record<string, unknown>) => {
    if (name === "altf_register_fss_codes") {
      const products = (tables.products ??= []);
      let added = 0;
      for (const code of args.p_codes as { productType: string; finCoNo: string; finPrdtCd: string }[]) {
        const exists = products.some(
          (p) =>
            p.product_type === code.productType &&
            p.fin_co_no === code.finCoNo &&
            p.fin_prdt_cd === code.finPrdtCd,
        );
        if (exists) continue;
        products.push({
          ...product(Math.max(0, ...products.map((p) => Number(p.id))) + 1, {
            source: "fss",
            product_type: code.productType,
            fin_co_no: code.finCoNo,
            fin_prdt_cd: code.finPrdtCd,
            bank_name: "",
            product_name: "",
            join_way: "",
            join_member: "",
          }),
        });
        added += 1;
      }
      return { data: added, error: null };
    }
    if (name === "altf_fss_registry") {
      const conditions = tables.preferential_conditions ?? [];
      const data = (tables.products ?? [])
        .filter((p) => p.source === "fss")
        .map((p) => ({
          id: p.id,
          productType: p.product_type,
          finCoNo: p.fin_co_no,
          finPrdtCd: p.fin_prdt_cd,
          isPublished: p.is_published,
          conditions: conditions
            .filter((c) => c.product_id === p.id)
            .sort((a, b) => Number(a.sort_order) - Number(b.sort_order))
            .map((c) => ({ id: c.id, label: c.label, rate: Number(c.rate) })),
        }));
      return { data, error: null };
    }
    if (name === "altf_replace_conditions")
      return { data: (args.p_conditions as unknown[]).length, error: null };
    return { data: 1, error: null };
  });

  function from(table: string) {
    const rows = (tables[table] ??= []);
    const filters: Filter[] = [];
    let mode: Mode = "select";
    let payload: Row | Row[] = {};
    let conflictKey = "id";

    const matching = () => rows.filter((row) => filters.every((f) => f(row)));
    const run = (): { data: Row[]; error: null } => {
      if (mode === "insert") {
        // 여러 행을 한 번에 넣는 insert([...])도 지원합니다.
        const inserted = (Array.isArray(payload) ? payload : [payload]).map((values) => {
          const id = Math.max(0, ...rows.map((r) => Number(r.id) || 0)) + 1;
          const row = {
            id,
            created_at: "2026-11-30T00:00:00Z",
            updated_at: "2026-11-30T00:00:00Z",
            ...DEFAULTS[table],
            ...values,
          };
          rows.push(row);
          return structuredClone(row);
        });
        return { data: inserted, error: null };
      }
      if (mode === "upsert") {
        // upsert(values, { onConflict }) : 같은 키가 있으면 바꾸고, 없으면 넣습니다.
        const values = payload as Row;
        const existing = rows.find((r) => r[conflictKey] === values[conflictKey]);
        if (existing) Object.assign(existing, values);
        else rows.push({ ...values });
        return { data: [structuredClone(existing ?? values)], error: null };
      }
      const found = matching();
      if (mode === "update") found.forEach((row) => Object.assign(row, payload as Row));
      if (mode === "delete") {
        for (const row of found) rows.splice(rows.indexOf(row), 1);
      }
      return { data: structuredClone(found), error: null };
    };

    const builder = {
      select: () => builder,
      insert: (values: Row | Row[]) => {
        mode = "insert";
        payload = values;
        return builder;
      },
      upsert: (values: Row, options?: { onConflict?: string }) => {
        mode = "upsert";
        payload = values;
        conflictKey = options?.onConflict ?? "id";
        return builder;
      },
      update: (values: Row) => {
        mode = "update";
        payload = values;
        return builder;
      },
      delete: () => {
        mode = "delete";
        return builder;
      },
      eq: (column: string, value: unknown) => {
        filters.push((row) => row[column] === value);
        return builder;
      },
      in: (column: string, values: unknown[]) => {
        filters.push((row) => values.includes(row[column]));
        return builder;
      },
      order: () => builder,
      maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
      single: async () => {
        const row = run().data[0];
        return row
          ? { data: row, error: null }
          : { data: null, error: { code: "PGRST116", message: "no rows" } };
      },
      // await builder → { data, error }
      then: (resolve: (value: ReturnType<typeof run>) => unknown) => resolve(run()),
    };
    return builder;
  }

  return { from, rpc, tables };
}

const product = (id: number, overrides: Row = {}): Row => ({
  id,
  product_type: "savings",
  source: "manual",
  fin_co_no: `CO-${id}`,
  fin_prdt_cd: `P-${id}`,
  bank_name: "A은행",
  product_name: `상품 ${id}`,
  join_way: "인터넷, 스마트폰",
  join_member: "실명의 개인",
  join_deny: "1",
  special_condition: "",
  maturity_interest: "",
  etc_note: "",
  max_limit: null,
  disclosure_month: "",
  is_published: true,
  synced_at: null,
  created_at: "2026-11-01",
  updated_at: "2026-11-01",
  ...overrides,
});

const fssRow = (finCoNo: string, finPrdtCd: string, overrides: Row = {}): Row => ({
  source: "fss",
  fin_co_no: finCoNo,
  fin_prdt_cd: finPrdtCd,
  bank_name: "",
  product_name: "",
  join_way: "",
  join_member: "",
  ...overrides,
});

export const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

/** 테스트용 기본 데이터: 직접 등록 적금 2개(12·24개월 / 6개월)·예금 1개·숨김 1개, 공시 상품 코드 2개(5 숨김, 6 노출) + 사용자별 내 상품 */
export function sampleTables(): Record<string, Row[]> {
  return {
    products: [
      product(1),
      product(2, { bank_name: "B저축은행" }),
      product(3, { product_type: "deposit" }),
      product(4, { is_published: false }),
      // 공시 상품은 코드·노출 여부만 저장합니다. (이름·금리는 금감원에서 실시간으로)
      product(5, fssRow("0010001", "FSS-SAV", { is_published: false })),
      product(6, fssRow("0010002", "FSS-DEP", { product_type: "deposit" })),
    ],
    product_options: [
      // numeric 열이 문자열로 오는 경우도 모델이 숫자로 바꾸는지 확인합니다.
      {
        id: 11,
        product_id: 1,
        save_term: 24,
        interest_type: "S",
        reserve_type: "S",
        base_rate: "3.10",
        max_rate: "3.60",
      },
      {
        id: 10,
        product_id: 1,
        save_term: 12,
        interest_type: "S",
        reserve_type: "S",
        base_rate: 3,
        max_rate: 3.5,
      },
      {
        id: 20,
        product_id: 2,
        save_term: 6,
        interest_type: "S",
        reserve_type: "F",
        base_rate: null,
        max_rate: 2.8,
      },
      {
        id: 30,
        product_id: 3,
        save_term: 12,
        interest_type: "M",
        reserve_type: "",
        base_rate: 3.3,
        max_rate: 3.5,
      },
    ],
    preferential_conditions: [
      { id: 101, product_id: 1, label: "카드 실적", rate: "0.20", sort_order: 2, created_at: "" },
      { id: 100, product_id: 1, label: "급여이체", rate: 0.3, sort_order: 1, created_at: "" },
    ],
    profiles: [
      {
        id: USER_A,
        email: "a@example.test",
        name: "사용자A",
        avatar: "",
        provider: "email",
        user_type: "user",
        is_active: true,
        email_alerts: false,
        created_at: "2026-11-01",
        updated_at: "2026-11-01",
      },
      {
        id: USER_B,
        email: "",
        name: "사용자B",
        avatar: "",
        provider: "custom:naver",
        user_type: "admin",
        is_active: true,
        email_alerts: false,
        created_at: "2026-11-02",
        updated_at: "2026-11-02",
      },
    ],
    product_requests: [
      {
        id: 1,
        kind: "correction",
        product_id: 1,
        product_type: "savings",
        bank_name: "A은행",
        product_name: "상품 1",
        save_term: 12,
        rate: "3.40",
        content: "금리가 올랐어요",
        submitter_id: USER_A,
        status: "pending",
        admin_note: "",
        reviewed_by: null,
        reviewed_at: null,
        created_product_id: null,
        created_at: "2026-11-10",
        updated_at: "2026-11-10",
      },
      {
        id: 2,
        kind: "new",
        product_id: null,
        product_type: "deposit",
        bank_name: "E은행",
        product_name: "E 예금",
        save_term: 12,
        rate: 3.6,
        content: "새 상품",
        submitter_id: USER_B,
        status: "approved",
        admin_note: "등록함",
        reviewed_by: USER_B,
        reviewed_at: "2026-11-11",
        created_product_id: 9,
        created_at: "2026-11-09",
        updated_at: "2026-11-11",
      },
    ],
    my_products: [
      {
        id: 1,
        user_id: USER_A,
        product_id: 1,
        product_type: "savings",
        bank_name: "A은행",
        product_name: "상품 1",
        amount: 300000,
        applied_rate: "3.30",
        months: 12,
        interest_type: "S",
        tax_type: "normal",
        start_date: "2026-03-31",
        memo: "",
        created_at: "2026-03-31",
        updated_at: "2026-03-31",
      },
      {
        id: 2,
        user_id: USER_B,
        product_id: null,
        product_type: "deposit",
        bank_name: "Z은행",
        product_name: "B의 예금",
        amount: 10000000,
        applied_rate: 3.5,
        months: 6,
        interest_type: "S",
        tax_type: "normal",
        start_date: "2026-01-10",
        memo: "",
        created_at: "2026-01-10",
        updated_at: "2026-01-10",
      },
    ],
  };
}
