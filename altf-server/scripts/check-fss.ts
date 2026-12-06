import "dotenv/config";
import { fetchFssProducts } from "../src/services/fss.service";
import type { ProductType } from "../src/types/database.types";

// 금감원 오픈 API가 지금 응답하는지 확인합니다. (DB에는 아무것도 저장하지 않음)
// 공시 내용은 약관 제9조 ③에 따라 저장하지 않고, 서버가 요청 때 실시간으로 받아 보여 줍니다.
// 사용법: npm run fss:check
async function main(): Promise<void> {
  const apiKey = process.env.FSS_API_KEY?.trim() ?? "";
  for (const type of ["deposit", "savings"] as ProductType[]) {
    const products = await fetchFssProducts(type, apiKey);
    const optionCount = products.reduce((sum, p) => sum + p.options.length, 0);
    const months = [...new Set(products.map((p) => p.disclosureMonth))].sort().reverse();
    console.log(
      `[FSS] ${type === "deposit" ? "정기예금" : "적금"}: 상품 ${products.length}개, 금리 옵션 ${optionCount}개, 공시월 ${months.join(", ")}`,
    );
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "금감원 조회 실패");
  process.exitCode = 1;
});
