import "dotenv/config";
import { fetchFssProducts } from "../src/services/fss.service";
import { syncFssProducts } from "../src/services/products.service";
import type { ProductType } from "../src/types/database.types";

// 금감원 공시 예·적금을 받아 DB에 저장합니다. (하루 1회 실행 권장)
// 사용법: npm run sync:products            → 예금·적금 모두
//         npm run sync:products -- savings → 적금만
async function main(): Promise<void> {
  const apiKey = process.env.FSS_API_KEY?.trim() ?? "";
  const arg = process.argv[2];
  const types: ProductType[] = arg === "deposit" || arg === "savings" ? [arg] : ["deposit", "savings"];

  for (const type of types) {
    const products = await fetchFssProducts(type, apiKey);
    const optionCount = products.reduce((sum, p) => sum + p.options.length, 0);
    console.log(`[FSS] ${type}: 상품 ${products.length}개, 금리 옵션 ${optionCount}개 수신`);
    const saved = await syncFssProducts(products);
    console.log(`[DB] ${type}: ${saved}개 상품 동기화 완료`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "상품 동기화 실패");
  process.exitCode = 1;
});
