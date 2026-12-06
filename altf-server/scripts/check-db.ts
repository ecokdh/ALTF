import "dotenv/config";
import { getSupabase, throwDatabaseError } from "../src/config/supabase";

// Supabase 연결과 schema.sql 적용 여부를 확인합니다. 사용법: npm run db:check
async function main(): Promise<void> {
  const db = getSupabase();
  for (const table of [
    "products",
    "product_options",
    "preferential_conditions",
    "profiles",
    "my_products",
    "product_requests",
    "app_events",
  ] as const) {
    const { count, error } = await db.from(table).select("id", { count: "exact", head: true });
    if (error) throwDatabaseError(error);
    console.log(`[Supabase] ${table} 테이블 확인 (${count ?? 0}행)`);
  }

  // 금감원 공시 상품: 코드 함수가 있고, 공시 내용을 저장하려 하면 DB가 거부하는지 확인합니다.
  const registry = await db.rpc("altf_fss_registry");
  if (registry.error) throwDatabaseError(registry.error);
  console.log(
    `[Supabase] 공시 상품 코드 ${Array.isArray(registry.data) ? registry.data.length : 0}개 등록됨`,
  );
  const copy = await db
    .from("products")
    .insert({
      product_type: "savings",
      source: "fss",
      fin_co_no: "DB-CHECK",
      fin_prdt_cd: "COPY",
      product_name: "복사",
    })
    .select("id");
  if (!copy.error) {
    await db.from("products").delete().eq("fin_co_no", "DB-CHECK");
    throw new Error("공시 상품 행에 공시 내용이 저장됩니다. 최신 schema.sql을 실행하세요.");
  }
  console.log("[Supabase] 공시 내용 저장 차단 확인 (약관 제9조 ③)");
  console.log("[Supabase] 연결 확인 성공");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "DB 연결 확인 실패");
  process.exitCode = 1;
});
