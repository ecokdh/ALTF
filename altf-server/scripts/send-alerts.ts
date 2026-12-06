import "dotenv/config";
import { sendDueAlerts, todayInKorea } from "../src/services/maturityAlerts.service";

// 오늘 보낼 만기 알림 메일을 보냅니다. (하루 한 번: GitHub Actions maturity-alerts.yml)
// 사용법: npm run alerts:send              → 실제 발송
//         npm run alerts:send -- --dry-run → 보낼 대상만 세고 보내지 않음
async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const today = todayInKorea();
  const result = await sendDueAlerts({ dryRun, today });
  console.log(
    `[만기 알림] ${today} ${dryRun ? "(보내지 않고 확인만)" : ""} 받는 사람 ${result.recipients}명, 알림 ${result.alerts}건, 실패 ${result.failed}건`,
  );
  if (result.failed > 0) process.exitCode = 1;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "만기 알림 실패");
  process.exitCode = 1;
});
