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
  ] as const) {
    const { count, error } = await db.from(table).select("id", { count: "exact", head: true });
    if (error) throwDatabaseError(error);
    console.log(`[Supabase] ${table} 테이블 확인 (${count ?? 0}행)`);
  }
  console.log("[Supabase] 연결 확인 성공");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "DB 연결 확인 실패");
  process.exitCode = 1;
});
