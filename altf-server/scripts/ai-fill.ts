import "dotenv/config";
import { getBatchStatus, runBatch } from "../src/services/conditionBatch.service";

// 우대조건 AI 일괄 정리. 사용법: npm run ai:fill -- [--dry-run] [--limit 20]
// 아직 정리되지 않은 상품만 돌립니다. (관리자 화면의 [우대조건 AI 정리] 버튼과 같은 동작)
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const limitIndex = args.indexOf("--limit");
  const limit = limitIndex >= 0 ? Number(args[limitIndex + 1]) : undefined;
  if (args.includes("--dry-run")) {
    const { pending } = await getBatchStatus();
    console.log(`[우대조건 AI 정리] 아직 정리되지 않은 상품 ${pending}개 (실행하지 않음)`);
    return;
  }
  const started = Date.now();
  const result = await runBatch({ limit });
  console.log(
    `[우대조건 AI 정리] ${result.total}개 중 저장 ${result.saved} · 조건 없음 ${result.empty} · 검토 필요 ${result.review} · 실패 ${result.failed} (${Math.round((Date.now() - started) / 1000)}초)`,
  );
  if (result.stoppedReason) {
    console.error(`중단: ${result.stoppedReason}`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
