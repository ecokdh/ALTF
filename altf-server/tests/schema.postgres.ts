import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { test, before, beforeEach, after } from "node:test";

// 실제 PostgreSQL(PGlite)에 schema.sql·seed.sql을 적용해 제약·트랜잭션·권한을 검사합니다.
const schema = readFileSync(path.join(__dirname, "../supabase/schema.sql"), "utf8");
const seed = readFileSync(path.join(__dirname, "../supabase/seed.sql"), "utf8");
// Supabase가 기본 제공하는 역할을 로컬 검사용으로만 만듭니다.
const roles = `create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb);`;

let db: PGlite;
before(async () => {
  db = new PGlite();
  await db.exec(roles);
  await db.exec(schema);
});
beforeEach(async () => {
  await db.exec(
    "reset role; truncate public.maturity_alert_log, public.condition_ai_runs, auth.users, public.profiles, public.my_products, public.product_requests, public.app_events, public.products, public.product_options, public.preferential_conditions restart identity cascade;",
  );
});
after(async () => {
  await db?.close();
});

const count = async (table: string) =>
  Number((await db.query<{ n: number }>(`select count(*)::int as n from public.${table}`)).rows[0]!.n);

// 금감원 공시 상품은 코드만 등록합니다. (공시 내용은 저장하지 않음 — 약관 제9조 ③)
const code = (finPrdtCd = "SAV01", productType = "savings") => ({
  productType,
  finCoNo: "0010001",
  finPrdtCd,
});
const register = (codes: unknown) =>
  db.query<{ n: number }>("select public.altf_register_fss_codes($1::jsonb) as n", [JSON.stringify(codes)]);
const registry = async () =>
  (await db.query<{ r: Record<string, unknown>[] }>("select public.altf_fss_registry() as r")).rows[0]!.r;

test("schema.sql은 다시 실행해도 오류 없이 데이터를 보존한다", async () => {
  await db.exec(seed);
  const before = await count("products");
  await db.exec(schema);
  assert.equal(await count("products"), before);
});

test("seed.sql은 빈 테이블에만 샘플을 넣고, 재실행해도 중복되지 않는다", async () => {
  await db.exec(seed);
  const products = await count("products");
  const options = await count("product_options");
  assert.equal(products, 7); // 적금 4 + 예금 2 + 정책 상품 1
  // 가상의 샘플은 실제 공시 상품과 섞이지 않도록 숨김 상태로 들어갑니다.
  const shown = await db.query<{ n: number }>(
    "select count(*)::int as n from public.products where is_published",
  );
  assert.equal(shown.rows[0]!.n, 0);
  assert.ok(options >= products);
  await db.exec(seed);
  assert.equal(await count("products"), products);
  assert.equal(await count("product_options"), options);
});

test("공시 코드 등록: 코드만 저장하고, 이미 있는 코드는 그대로 둔다", async () => {
  assert.equal((await register([code("A"), code("B"), code("A", "deposit")])).rows[0]!.n, 3);
  assert.equal((await register([code("A"), code("C"), code("C")])).rows[0]!.n, 1);
  assert.equal(await count("products"), 4);
  // 이미 있는 코드는 번호를 쓰지 않으므로 다음 번호가 건너뛰지 않습니다.
  await register([code("A"), code("B"), code("C")]);
  await register([code("D")]);
  const { rows: ids } = await db.query<{ id: string }>("select max(id) as id from public.products");
  assert.equal(Number(ids[0]!.id), 5);
  const { rows } = await db.query<{ source: string; bank_name: string; product_name: string }>(
    "select distinct source, bank_name, product_name from public.products",
  );
  assert.deepEqual(rows, [{ source: "fss", bank_name: "", product_name: "" }]);
  assert.equal(await count("product_options"), 0);
});

test("다시 등록해도 관리자가 정한 노출 여부와 우대조건 정리는 남고, registry가 함께 돌려준다", async () => {
  await register([code("A")]);
  await db.exec(`
    update public.products set is_published = false;
    insert into public.preferential_conditions (product_id, label, rate, sort_order)
      select id, '카드 실적', 0.2, 2 from public.products union all select id, '급여이체', 0.3, 1 from public.products;
  `);
  await register([code("A")]);
  assert.deepEqual(await registry(), [
    {
      id: 1,
      productType: "savings",
      finCoNo: "0010001",
      finPrdtCd: "A",
      isPublished: false,
      conditions: [
        { id: 2, label: "급여이체", rate: 0.3 },
        { id: 1, label: "카드 실적", rate: 0.2 },
      ],
    },
  ]);
});

test("공시 상품 행에는 공시 내용(이름·조건 등)을 넣을 수 없다 (약관 제9조 ③을 DB가 막음)", async () => {
  await assert.rejects(
    db.exec(
      "insert into public.products (product_type, source, fin_co_no, fin_prdt_cd, product_name) values ('savings','fss','1','X','복사한 이름')",
    ),
    /altf_products_fss_no_copy/,
  );
  await register([code("A")]);
  await assert.rejects(
    db.exec("update public.products set special_condition = '복사한 조건'"),
    /altf_products_fss_no_copy/,
  );
  // 직접 등록 상품은 이름이 반드시 있어야 합니다.
  await assert.rejects(
    db.exec(
      "insert into public.products (product_type, source, fin_co_no, fin_prdt_cd) values ('savings','manual','M','1')",
    ),
    /altf_products_manual_names/,
  );
});

test("예전 버전처럼 공시 내용을 복사해 둔 DB에 schema.sql을 다시 실행하면 복사본만 지워진다", async () => {
  await register([code("A")]);
  await db.exec(`
    alter table public.products drop constraint altf_products_fss_no_copy;
    update public.products set bank_name = 'A은행', product_name = 'A 적금', special_condition = '원문', disclosure_month = '202611';
    insert into public.product_options (product_id, save_term, interest_type, reserve_type, max_rate) select id, 12, 'S', 'S', 3.5 from public.products;
    insert into public.preferential_conditions (product_id, label, rate) select id, '급여이체', 0.3 from public.products;
  `);
  await db.exec(schema);
  const { rows } = await db.query<{ bank_name: string; special_condition: string; disclosure_month: string }>(
    "select bank_name, special_condition, disclosure_month from public.products",
  );
  assert.deepEqual(rows, [{ bank_name: "", special_condition: "", disclosure_month: "" }]);
  assert.equal(await count("product_options"), 0);
  assert.equal(await count("preferential_conditions"), 1); // 우리가 정리한 우대조건은 남음
  await assert.rejects(
    db.exec("update public.products set bank_name = 'A은행'"),
    /altf_products_fss_no_copy/,
  );
});

test("배열이 아닌 입력은 INVALID_SYNC_PAYLOAD 오류", async () => {
  await assert.rejects(
    db.query("select public.altf_register_fss_codes('{}'::jsonb)"),
    /INVALID_SYNC_PAYLOAD/,
  );
});

test("CHECK 제약: 금리 범위·상품 종류·우대금리 값이 틀리면 저장을 거부한다", async () => {
  await assert.rejects(
    db.exec(
      "insert into public.products (product_type, fin_co_no, fin_prdt_cd, bank_name, product_name) values ('loan','1','1','A','A')",
    ),
  );
  await db.exec(seed);
  await assert.rejects(
    db.exec(
      "insert into public.product_options (product_id, save_term, interest_type, max_rate) select id, 6, 'S', 150 from public.products",
    ),
  );
  await assert.rejects(
    db.exec(
      "insert into public.preferential_conditions (product_id, label, rate) select id, '조건', 0 from public.products",
    ),
  );
});

test("상품을 지우면 금리 옵션·우대조건도 함께 지워진다 (on delete cascade)", async () => {
  await db.exec(seed);
  await db.exec("delete from public.products");
  assert.equal(await count("product_options"), 0);
  assert.equal(await count("preferential_conditions"), 0);
});

test("브라우저 역할(anon·authenticated)은 테이블과 공시 코드 함수에 직접 접근할 수 없다", async () => {
  await db.exec(seed);
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query("select * from public.products"), /permission denied/);
    await assert.rejects(register([code()]), /permission denied/);
    await assert.rejects(db.query("select public.altf_fss_registry()"), /permission denied/);
    await db.exec("reset role");
  }
  // 서버(service_role)는 읽을 수 있습니다.
  await db.exec("set role service_role");
  assert.ok((await db.query("select id from public.products")).rows.length > 0);
  await db.exec("reset role");
});

// ───────────── 4단계: 관리자 상품 관리 · 회원 · 내 상품 ─────────────
const ADMIN = "11111111-1111-4111-8111-111111111111";
const USER = "22222222-2222-4222-8222-222222222222";
const addUsers = () =>
  db.query(
    `insert into auth.users values
      ($1, 'admin@example.test', '{"name":"관리자","user_type":"admin"}', '{"provider":"email"}'),
      ($2, 'user@example.test', '{"name":"사용자"}', '{"provider":"email"}')`,
    [ADMIN, USER],
  );
const manualProduct = (overrides: Record<string, unknown> = {}) => ({
  productType: "savings",
  bankName: "정책상품",
  productName: "청년 적금",
  joinWay: "은행 앱",
  maxLimit: 700000,
  options: [{ saveTerm: 60, interestType: "S", reserveType: "F", baseRate: 4.5, maxRate: 6.0 }],
  conditions: [
    { label: "소득 우대", rate: 0.5 },
    { label: "급여이체", rate: 0.6 },
  ],
  ...overrides,
});
const saveManual = (id: number | null, product: unknown) =>
  db.query<{ id: string }>("select public.altf_save_manual_product($1, $2::jsonb) as id", [
    id,
    JSON.stringify(product),
  ]);

test("직접 등록 상품을 옵션·우대조건과 함께 만들고, 수정하면 통째로 교체한다", async () => {
  const id = Number((await saveManual(null, manualProduct())).rows[0]!.id);
  assert.equal(await count("product_options"), 1);
  assert.equal(await count("preferential_conditions"), 2);

  await saveManual(
    id,
    manualProduct({ productName: "청년 적금 v2", conditions: [{ label: "마케팅 동의", rate: 0.4 }] }),
  );
  const { rows } = await db.query<{ product_name: string; source: string }>(
    "select product_name, source from public.products",
  );
  assert.deepEqual(rows, [{ product_name: "청년 적금 v2", source: "manual" }]);
  const labels = await db.query<{ label: string; sort_order: number }>(
    "select label, sort_order from public.preferential_conditions",
  );
  assert.deepEqual(labels.rows, [{ label: "마케팅 동의", sort_order: 1 }]);
});

test("공시 상품은 직접 수정할 수 없고, 잘못된 옵션이 있으면 전체가 롤백된다", async () => {
  await register([code()]);
  await assert.rejects(saveManual(1, manualProduct()), /NOT_MANUAL_PRODUCT/);
  await assert.rejects(saveManual(999, manualProduct()), /PRODUCT_NOT_FOUND/);
  await assert.rejects(saveManual(null, manualProduct({ options: [] })), /INVALID_PRODUCT_PAYLOAD/);
  await assert.rejects(
    saveManual(null, manualProduct({ options: [{ saveTerm: 12, interestType: "X", maxRate: 3 }] })),
  );
  assert.equal(await count("products"), 1); // 공시 상품 하나만 남음
});

test("우대조건 정리는 공시 상품에도 가능하고 순서를 저장한다", async () => {
  await register([code()]);
  const saved = await db.query<{ n: number }>("select public.altf_replace_conditions(1, $1::jsonb) as n", [
    JSON.stringify([
      { label: "급여이체", rate: 0.3 },
      { label: "카드 실적", rate: 0.2 },
    ]),
  ]);
  assert.equal(saved.rows[0]!.n, 2);
  await db.query("select public.altf_replace_conditions(1, '[]'::jsonb)");
  assert.equal(await count("preferential_conditions"), 0);
  await assert.rejects(
    db.query("select public.altf_replace_conditions(99, '[]'::jsonb)"),
    /PRODUCT_NOT_FOUND/,
  );
});

test("가입하면 프로필이 생기고, metadata로 관리자 권한을 얻을 수 없다", async () => {
  await addUsers();
  const { rows } = await db.query<{ name: string; user_type: string }>(
    "select name, user_type from public.profiles order by email",
  );
  assert.deepEqual(rows, [
    { name: "관리자", user_type: "user" },
    { name: "사용자", user_type: "user" },
  ]);
});

test("마지막 관리자는 일반 사용자로 내릴 수 없다", async () => {
  await addUsers();
  await db.query("select * from public.set_altf_user_type($1, 'admin')", [ADMIN]);
  await assert.rejects(
    db.query("select * from public.set_altf_user_type($1, 'user')", [ADMIN]),
    /LAST_ADMIN/,
  );
  await db.query("select * from public.set_altf_user_type($1, 'admin')", [USER]);
  await db.query("select * from public.set_altf_user_type($1, 'user')", [ADMIN]);
  await assert.rejects(
    db.query("select * from public.set_altf_user_type($1, 'owner')", [USER]),
    /INVALID_USER_TYPE/,
  );
});

test("내 상품: 상품이 지워져도 기록은 남고, 회원이 탈퇴하면 함께 지워진다", async () => {
  await addUsers();
  await db.exec(seed);
  await db.query(
    `insert into public.my_products (user_id, product_id, product_type, bank_name, product_name, amount, applied_rate, months, start_date)
     values ($1, 1, 'savings', 'A은행', 'A 스마트 적금', 300000, 3.3, 12, '2026-01-15')`,
    [USER],
  );
  await assert.rejects(
    db.query(
      `insert into public.my_products (user_id, product_type, bank_name, product_name, amount, applied_rate, months, start_date)
       values ($1, 'savings', 'A', 'A', 0, 3, 12, '2026-01-01')`,
      [USER],
    ),
  );
  await db.exec("delete from public.products where id = 1");
  const kept = await db.query<{ product_id: number | null }>("select product_id from public.my_products");
  assert.deepEqual(kept.rows, [{ product_id: null }]);
  await db.query("delete from auth.users where id = $1", [USER]);
  assert.equal(await count("my_products"), 0);
});

test("브라우저 역할은 프로필·내 상품·관리 함수에도 접근할 수 없다", async () => {
  await addUsers();
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query("select * from public.profiles"), /permission denied/);
    await assert.rejects(db.query("select * from public.my_products"), /permission denied/);
    await assert.rejects(saveManual(null, manualProduct()), /permission denied/);
    await assert.rejects(
      db.query("select * from public.set_altf_user_type($1, 'admin')", [USER]),
      /permission denied/,
    );
    await db.exec("reset role");
  }
});

test("Google·네이버 가입도 프로필이 생기고, 이메일이 없어도 저장된다", async () => {
  await db.query(
    `insert into auth.users values
      ($1, 'g@example.test', '{"full_name":"구글 사용자","avatar_url":"https://img.example/g.png"}', '{"provider":"google"}'),
      ($2, null, '{"nickname":"네이버닉"}', '{"provider":"custom:naver"}')`,
    [ADMIN, USER],
  );
  const { rows } = await db.query<{ email: string; name: string; avatar: string; provider: string }>(
    "select email, name, avatar, provider from public.profiles order by provider",
  );
  assert.deepEqual(rows, [
    { email: "", name: "네이버닉", avatar: "", provider: "custom:naver" },
    { email: "g@example.test", name: "구글 사용자", avatar: "https://img.example/g.png", provider: "google" },
  ]);
});

// ───────────── 계정 비활성화 · 제보 승인 · 인기 상품 ─────────────
const makeAdmin = () => db.query("select * from public.set_altf_user_type($1, 'admin')", [ADMIN]);
const addRequest = (kind: "new" | "correction", extra = "") =>
  db.query<{ id: string }>(
    `insert into public.product_requests (kind, product_type, bank_name, product_name, save_term, rate, content, submitter_id${extra ? ", product_id" : ""})
     values ($1, 'savings', 'E은행', 'E 적금', 12, 3.7, '홈페이지에서 봤어요', $2${extra ? ", " + extra : ""}) returning id`,
    [kind, USER],
  );
const approve = (id: number, reviewer = ADMIN) =>
  db.query<{ pid: string | null }>("select public.altf_approve_request($1, $2, '확인했습니다') as pid", [
    id,
    reviewer,
  ]);

test("계정 비활성화: 일반 사용자는 가능, 마지막 관리자는 불가", async () => {
  await addUsers();
  await makeAdmin();
  await assert.rejects(db.query("select public.deactivate_altf_account($1)", [ADMIN]), /LAST_ADMIN/);
  await db.query("select public.deactivate_altf_account($1)", [USER]);
  const { rows } = await db.query<{ is_active: boolean }>(
    "select is_active from public.profiles where id = $1",
    [USER],
  );
  assert.equal(rows[0]!.is_active, false);
});

test("새 상품 제보 승인: 숨김 상품과 금리 옵션을 만들고, 두 번 승인해도 하나만 생긴다", async () => {
  await addUsers();
  await makeAdmin();
  const id = Number((await addRequest("new")).rows[0]!.id);
  const first = Number((await approve(id)).rows[0]!.pid);
  const second = Number((await approve(id)).rows[0]!.pid);
  assert.equal(first, second);
  assert.equal(await count("products"), 1);
  const { rows } = await db.query<{
    is_published: boolean;
    source: string;
    max_rate: string;
    reserve_type: string;
  }>(
    "select p.is_published, p.source, o.max_rate, o.reserve_type from public.products p join public.product_options o on o.product_id = p.id",
  );
  assert.deepEqual(
    rows.map((r) => ({ ...r, max_rate: Number(r.max_rate) })),
    [{ is_published: false, source: "manual", max_rate: 3.7, reserve_type: "S" }],
  );
  const req = await db.query<{ status: string; reviewed_by: string; admin_note: string }>(
    "select status, reviewed_by, admin_note from public.product_requests",
  );
  assert.deepEqual(req.rows, [{ status: "approved", reviewed_by: ADMIN, admin_note: "확인했습니다" }]);
});

test("정정 요청 승인은 상품을 만들지 않고, 관리자가 아니면 승인할 수 없다", async () => {
  await addUsers();
  await makeAdmin();
  await db.exec(seed);
  const id = Number((await addRequest("correction", "1")).rows[0]!.id);
  await assert.rejects(approve(id, USER), /REVIEWER_NOT_ADMIN/);
  assert.equal((await approve(id)).rows[0]!.pid, null);
  assert.equal(await count("products"), 7);
});

test("거절된 제보는 승인할 수 없고, 새 상품 제보는 기간·금리가 필수", async () => {
  await addUsers();
  await makeAdmin();
  const id = Number((await addRequest("new")).rows[0]!.id);
  await db.query("update public.product_requests set status = 'rejected' where id = $1", [id]);
  await assert.rejects(approve(id), /REQUEST_NOT_PENDING/);
  await assert.rejects(approve(999), /REQUEST_NOT_FOUND/);
  await assert.rejects(
    db.query(
      "insert into public.product_requests (kind, product_type, bank_name, product_name, content, submitter_id) values ('new','savings','E','E','x',$1)",
      [USER],
    ),
  );
});

test("인기 상품: 노출 중인 상품만, 담은 사람 수 순으로 센다", async () => {
  await addUsers();
  await db.exec(seed);
  await db.exec("update public.products set is_published = true"); // 샘플은 숨김으로 들어오므로 노출로 바꿔 검사
  const hold = (user: string, productId: number) =>
    db.query(
      `insert into public.my_products (user_id, product_id, product_type, bank_name, product_name, amount, applied_rate, months, start_date)
       values ($1, $2, 'savings', 'A', 'A', 1000, 3, 12, '2026-01-01')`,
      [user, productId],
    );
  await hold(ADMIN, 2);
  await hold(USER, 2);
  await hold(USER, 2); // 같은 사람이 두 번 담아도 1명
  await hold(USER, 1);
  await hold(USER, 3);
  await db.exec("update public.products set is_published = false where id = 3");
  const { rows } = await db.query<{ product_id: string; holders: string }>(
    "select * from public.altf_popular_products(5)",
  );
  assert.deepEqual(
    rows.map((r) => [Number(r.product_id), Number(r.holders)]),
    [
      [2, 2],
      [1, 1],
    ],
  );
});

test("브라우저 역할은 제보 테이블과 승인·인기 함수에 접근할 수 없다", async () => {
  await addUsers();
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query("select * from public.product_requests"), /permission denied/);
    await assert.rejects(approve(1), /permission denied/);
    await assert.rejects(db.query("select * from public.altf_popular_products(5)"), /permission denied/);
    await db.exec("reset role");
  }
});

// ───────────── KPI 이벤트 ─────────────
test("KPI: 비교 실행률·상품 등록률·재방문율을 익명 방문자 기준으로 센다", async () => {
  const v = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  const log = (type: string, visitor: number, daysAgo: number) =>
    db.query(
      `insert into public.app_events (event_type, visitor_id, created_at) values ($1, $2, now() - make_interval(days => $3))`,
      [type, v(visitor), daysAgo],
    );
  // 지난 주(8~13일 전) 방문자: 1, 2, 3
  for (const id of [1, 2, 3]) await log("visit", id, 10);
  // 이번 주 방문자: 1, 2(재방문), 4, 5(신규)
  for (const id of [1, 2, 4, 5]) await log("visit", id, 2);
  await log("compare_run", 1, 2);
  await log("compare_run", 1, 1); // 같은 사람이 여러 번 실행해도 1명
  await log("compare_run", 4, 1);
  await log("product_register", 4, 1);
  await log("product_register", 5, 1); // 비교를 안 한 사람의 등록은 등록률에 넣지 않음
  const { rows } = await db.query<Record<string, string>>("select * from public.altf_kpi(7)");
  assert.deepEqual(Object.fromEntries(Object.entries(rows[0]!).map(([k, n]) => [k, Number(n)])), {
    visitors: 4,
    compare_visitors: 2,
    register_visitors: 1,
    previous_visitors: 3,
    returning_visitors: 2,
  });
  await assert.rejects(
    db.query(`insert into public.app_events (event_type, visitor_id) values ('click', $1)`, [v(1)]),
  );
});

test("브라우저 역할은 이벤트 테이블과 KPI 함수에 접근할 수 없다", async () => {
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query("select * from public.app_events"), /permission denied/);
    await assert.rejects(db.query("select * from public.altf_kpi(7)"), /permission denied/);
    await db.exec("reset role");
  }
});

test("만기 알림 기록: 같은 상품·단계·만기일은 한 번만, 내 상품을 지우면 함께 지워지고 브라우저는 접근 불가", async () => {
  await addUsers();
  await db.query(
    `insert into public.my_products (user_id, product_type, bank_name, product_name, amount, applied_rate, months, start_date)
     values ($1, 'savings', 'A', 'A', 1000, 3, 12, '2026-01-01')`,
    [USER],
  );
  const { rows } = await db.query<{ email_alerts: boolean }>(
    "select email_alerts from public.profiles where id = $1",
    [USER],
  );
  assert.equal(rows[0]!.email_alerts, false); // 기본은 받지 않음
  const log = (kind: string, maturity = "2027-01-01") =>
    db.query(
      "insert into public.maturity_alert_log (my_product_id, kind, maturity_date) values (1, $1, $2)",
      [kind, maturity],
    );
  await log("d30");
  await assert.rejects(log("d30"), /duplicate key/);
  await log("d30", "2027-02-01"); // 만기일이 바뀌면 다시 알릴 수 있음
  await assert.rejects(log("d99"));
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query("select * from public.maturity_alert_log"), /permission denied/);
    await db.exec("reset role");
  }
  await db.exec("delete from public.my_products");
  assert.equal(await count("maturity_alert_log"), 0);
});

test("우대조건 AI 정리 기록: 상품마다 하나, 정해진 상태만, 상품을 지우면 함께 지워지고 브라우저는 접근 불가", async () => {
  await db.exec(seed);
  const run = (productId: number, status: string, hash = "abcdef0123456789") =>
    db.query(
      `insert into public.condition_ai_runs (product_id, text_hash, status) values ($1, $2, $3)
       on conflict (product_id) do update set text_hash = excluded.text_hash, status = excluded.status`,
      [productId, hash, status],
    );
  await run(1, "empty");
  await run(1, "saved"); // 같은 상품은 덮어씀
  const { rows } = await db.query<{ status: string }>("select status from public.condition_ai_runs");
  assert.deepEqual(rows, [{ status: "saved" }]);
  await assert.rejects(run(2, "unknown"));
  await assert.rejects(run(2, "saved", "short"));
  await assert.rejects(run(9999, "saved")); // 없는 상품
  for (const role of ["anon", "authenticated"]) {
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query("select * from public.condition_ai_runs"), /permission denied/);
    await db.exec("reset role");
  }
  await db.query("delete from public.products where id = 1");
  assert.equal(await count("condition_ai_runs"), 0);
});
