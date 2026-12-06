import "dotenv/config";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import type { AddressInfo } from "node:net";
import { createClient } from "@supabase/supabase-js";
import createApp from "../src/app";
import { getSupabase, throwDatabaseError } from "../src/config/supabase";

/**
 * 실제 Supabase 통합 검사 (8주차 test:live 방식)
 * - 이 실행에서 만든 임시 계정 2개·상품·제보만 만들고, 끝나면 모두 지웁니다. (기존 데이터는 건드리지 않음)
 * - 실제 Auth 로그인 → 실제 토큰으로 Express API를 호출해 401·403·소유자 확인·트랜잭션 승인을 검사합니다.
 * 사용법: npm run test:live   (서버 .env에 SUPABASE_PUBLISHABLE_KEY 필요)
 */
async function main(): Promise<void> {
  const db = getSupabase();
  const url = process.env.SUPABASE_URL!;
  const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!publishableKey || publishableKey.includes("replace_with"))
    throw new Error("실제 로그인 검사에는 서버 .env의 SUPABASE_PUBLISHABLE_KEY(공개 키)가 필요합니다.");

  const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
  const anonymous = createClient(url, publishableKey, options);
  const run = `altf-live-${Date.now()}-${randomBytes(3).toString("hex")}`;
  const password = `Lv!${randomBytes(18).toString("base64url")}`;
  const emails = { admin: `${run}-admin@example.com`, user: `${run}-user@example.com` };
  const accountIds: string[] = [];
  const productIds: number[] = [];
  // 검사 중 잠깐 바꾼 공시 상품: 끝나면 노출·우대조건을 원래대로 돌려놓습니다.
  let touchedFssId: number | null = null;
  const report: string[] = [];

  const server = createApp().listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  async function api(path: string, expected: number, token?: string, method = "GET", body?: unknown) {
    const response = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    assert.equal(response.status, expected, `${method} ${path}: ${text}`);
    return text ? JSON.parse(text) : null;
  }

  let success = false;
  try {
    // 1. 실제 가입: 프로필 트리거와 "metadata로 관리자 권한 얻기" 차단 확인
    for (const role of ["admin", "user"] as const) {
      const { data, error } = await db.auth.admin.createUser({
        email: emails[role],
        password,
        email_confirm: true,
        user_metadata: { name: role === "admin" ? "검사용 관리자" : "검사용 사용자", user_type: "admin" },
      });
      if (error) throw error;
      accountIds.push(data.user.id);
    }
    const [adminId, userId] = accountIds as [string, string];
    const profiles = await db.from("profiles").select("*").in("id", accountIds);
    if (profiles.error) throwDatabaseError(profiles.error);
    assert.equal(profiles.data?.length, 2);
    assert.ok(
      profiles.data?.every((p) => p.user_type === "user"),
      "가입 직후에는 모두 일반 사용자여야 합니다.",
    );
    const promote = await db.rpc("set_altf_user_type", { p_user_id: adminId, p_user_type: "admin" });
    if (promote.error) throwDatabaseError(promote.error);

    const tokenOf = async (email: string) => {
      const client = createClient(url, publishableKey, options);
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return { client, token: data.session.access_token };
    };
    const admin = await tokenOf(emails.admin);
    const user = await tokenOf(emails.user);
    report.push("실제 가입·로그인, 프로필 자동 생성, metadata 역할 위조 차단");

    // 2. 인증·권한 (401 → 403 → 200), 브라우저의 DB 직접 접근 차단
    await api("/api/products", 200);
    await api("/api/my-products", 401);
    await api("/api/my-products", 401, "invalid-token");
    await api("/api/admin/products", 403, user.token);
    await api("/api/users/all", 403, user.token);
    assert.equal((await api("/api/auth/me", 200, user.token)).data.user.id, userId);
    assert.ok(
      (await api("/api/users/all", 200, admin.token)).data.users.some((u: { id: string }) => u.id === userId),
    );
    assert.ok(
      (await anonymous.from("products").select("id")).error,
      "비로그인 브라우저의 DB 직접 조회는 막혀야 합니다.",
    );
    assert.ok(
      (await user.client.from("my_products").select("id")).error,
      "로그인 브라우저도 DB에 직접 접근할 수 없어야 합니다.",
    );
    report.push("401/403/200 권한, 회원 목록, 브라우저 DB 직접 접근 차단");

    // 3. 내 상품: 소유자만 조회·수정·삭제
    const products = await api("/api/products?type=savings", 200);
    const target = products.data[0];
    assert.ok(target, "노출 중인 적금 상품이 하나 이상 필요합니다. (seed.sql)");
    const mine = await api("/api/my-products", 201, user.token, "POST", {
      productId: target.id,
      amount: 300000,
      appliedRate: 3.3,
      months: 12,
      startDate: "2026-01-15",
    });
    assert.equal(mine.data.productName, target.productName);
    assert.equal(mine.data.maturityDate, "2027-01-15");
    assert.deepEqual((await api("/api/my-products", 200, admin.token)).data, []);
    await api(`/api/my-products/${mine.data.id}`, 404, admin.token, "DELETE");
    await api(`/api/my-products/${mine.data.id}`, 204, user.token, "DELETE");
    report.push("내 상품 등록(상품명은 DB 값), 다른 사람 기록 조회·삭제 차단(404)");

    // 3-1. 금감원 공시 상품 (실시간 조회, 공시 내용은 DB에 저장하지 않음 — 약관 제9조 ③)
    if (process.env.FSS_API_KEY?.trim()) {
      const source = (await api("/api/products/source", 200)).data;
      assert.equal(source.status, "live", `금감원 조회 상태: ${source.status}`);
      assert.equal(source.attribution, "금융상품통합비교공시시스템(금융감독원) 금융회사 상품정보");
      const fss = products.data.find(
        (p: { source: string; conditions: unknown[] }) => p.source === "fss" && p.conditions.length === 0,
      );
      assert.ok(fss, "금감원 적금 상품이 목록에 있어야 합니다.");
      touchedFssId = fss.id;

      const stored = await db.from("products").select("*").eq("id", fss.id).single();
      if (stored.error) throwDatabaseError(stored.error);
      assert.equal(stored.data.source, "fss");
      assert.equal(stored.data.product_name, "", "공시 상품 이름이 DB에 저장되면 안 됩니다.");
      assert.equal(stored.data.special_condition, "");
      const storedOptions = await db.from("product_options").select("id").eq("product_id", fss.id);
      assert.equal(storedOptions.data?.length, 0, "공시 금리가 DB에 저장되면 안 됩니다.");

      const joined = await api("/api/my-products", 201, user.token, "POST", {
        productId: fss.id,
        amount: 300000,
        appliedRate: fss.options[0].maxRate,
        months: fss.options[0].saveTerm,
        startDate: "2026-01-15",
      });
      assert.equal(joined.data.productName, fss.productName);
      assert.equal(joined.data.bankName, fss.bankName);
      await api(`/api/my-products/${joined.data.id}`, 204, user.token, "DELETE");

      await api(`/api/admin/products/${fss.id}/publish`, 200, admin.token, "PATCH", { isPublished: false });
      await api(`/api/products/${fss.id}`, 404);
      await api(`/api/admin/products/${fss.id}/publish`, 200, admin.token, "PATCH", { isPublished: true });
      await api(`/api/admin/products/${fss.id}/conditions`, 200, admin.token, "PUT", {
        conditions: [{ label: "통합 검사 조건", rate: 0.2 }],
      });
      const detail = await api(`/api/products/${fss.id}`, 200);
      assert.equal(detail.data.productName, fss.productName);
      assert.deepEqual(
        detail.data.conditions.map((c: { label: string; rate: number }) => [c.label, c.rate]),
        [["통합 검사 조건", 0.2]],
      );
      await api(`/api/admin/products/${fss.id}/conditions`, 200, admin.token, "PUT", { conditions: [] });

      await api("/api/admin/fss/refresh", 403, user.token, "POST", {});
      const refreshed = await api("/api/admin/fss/refresh", 200, admin.token, "POST", {});
      assert.ok(refreshed.data.deposit > 0 && refreshed.data.savings > 0);
      report.push(
        `금감원 실시간 조회(예금 ${refreshed.data.deposit}·적금 ${refreshed.data.savings}개), DB에는 코드만, 내 상품 등록·숨김·우대조건 정리·다시 불러오기`,
      );
    } else {
      report.push("금감원 검사 건너뜀 (FSS_API_KEY 없음)");
    }

    // 4. 제보 → 관리자 승인 (SQL 트랜잭션): 숨김 상품 생성, 두 번 승인해도 하나
    const request = await api("/api/requests", 201, user.token, "POST", {
      kind: "new",
      productType: "deposit",
      bankName: `${run} 은행`,
      productName: `${run} 예금`,
      saveTerm: 12,
      rate: 3.6,
      content: "통합 검사",
    });
    await api(`/api/requests/${request.data.id}/approve`, 403, user.token, "POST", {});
    const approved = await api(`/api/requests/${request.data.id}/approve`, 200, admin.token, "POST", {
      note: "검사",
    });
    const again = await api(`/api/requests/${request.data.id}/approve`, 200, admin.token, "POST", {});
    assert.ok(approved.data.createdProductId);
    assert.equal(again.data.createdProductId, approved.data.createdProductId);
    productIds.push(approved.data.createdProductId);
    await api(`/api/products/${approved.data.createdProductId}`, 404); // 숨김 상태라 공개 API에는 없음
    const myRequests = await api("/api/requests/mine", 200, user.token);
    assert.equal(myRequests.data[0].status, "approved");
    report.push("제보 → 승인 트랜잭션, 중복 승인 방지, 승인 상품은 숨김 상태");

    // 5. 프로필 수정·마지막 관리자 보호
    const renamed = await api("/api/users/profile", 200, user.token, "PUT", {
      name: "이름 바꿈",
      userType: "admin",
    });
    assert.equal(renamed.data.user.name, "이름 바꿈");
    assert.equal(renamed.data.user.userType, "user");
    await api("/api/products/popular", 200);
    report.push("프로필 수정(역할은 바꿀 수 없음), 인기 상품 조회");
    success = true;
  } finally {
    // 이 실행에서 만든 것만 지웁니다. (제보·내 상품은 계정 삭제 시 cascade)
    if (touchedFssId !== null) {
      await db.from("products").update({ is_published: true }).eq("id", touchedFssId);
      await db.from("preferential_conditions").delete().eq("product_id", touchedFssId);
    }
    for (const id of productIds) await db.from("products").delete().eq("id", id).eq("source", "manual");
    for (const id of accountIds) {
      const result = await db.auth.admin.deleteUser(id);
      if (result.error) console.error(`임시 계정 정리 실패: ${result.error.message}`);
    }
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
  }
  if (success) {
    console.log("실제 Supabase 통합 검사 통과 (임시 데이터 정리 완료)");
    for (const line of report) console.log(` ✔ ${line}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "통합 검사 실패");
  process.exitCode = 1;
});
