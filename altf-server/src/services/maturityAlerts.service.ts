import { getSupabase, throwDatabaseError } from "../config/supabase";
import { getMailer, type MailMessage, type Mailer } from "../config/mailer";
import MyProduct from "../models/myProduct.model";
import type { AlertKind, ProfileRow } from "../types/database.types";
import HttpError from "../utils/httpError";

/**
 * 만기 알림 이메일 (원페이저 03 P2)
 * - 내 정보에서 "만기 알림 메일 받기"를 켠 사람에게만 보냅니다.
 * - 상품마다 만기 30일 전·7일 전·당일, 단계별로 한 번씩만 보냅니다. (발송 기록: maturity_alert_log)
 * - 하루 한 번 실행되지 못한 날이 있어도 놓치지 않도록 단계를 "기간"으로 잡습니다.
 */
const DAY = 24 * 60 * 60 * 1000;

/** 오늘 날짜 (한국 시간 기준 YYYY-MM-DD) */
export function todayInKorea(now = new Date()): string {
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);
}

/** 만기까지 남은 날 → 보낼 단계. 30~8일: d30, 7~1일: d7, 당일~3일 지남: d0 */
export function alertKindFor(daysLeft: number): AlertKind | null {
  if (daysLeft >= 8 && daysLeft <= 30) return "d30";
  if (daysLeft >= 1 && daysLeft <= 7) return "d7";
  if (daysLeft >= -3 && daysLeft <= 0) return "d0";
  return null;
}

export interface PlannedAlert {
  item: MyProduct;
  kind: AlertKind;
  daysLeft: number;
}

/** 보낼 알림 고르기 (순수 함수): 단계에 해당하고 아직 보내지 않은 상품만, 만기 가까운 순 */
export function planAlerts(items: MyProduct[], sent: Set<string>, today: string): PlannedAlert[] {
  return items
    .flatMap((item) => {
      const daysLeft = daysBetween(today, item.maturityDate);
      const kind = alertKindFor(daysLeft);
      if (!kind || sent.has(sentKey(item.id, kind, item.maturityDate))) return [];
      return [{ item, kind, daysLeft }];
    })
    .sort((a, b) => a.daysLeft - b.daysLeft || a.item.id - b.item.id);
}

const sentKey = (id: number, kind: string, maturityDate: string) => `${id}|${kind}|${maturityDate}`;

const won = (value: number) => `${value.toLocaleString("ko-KR")}원`;
const dDay = (days: number) => (days > 0 ? `D-${days}` : days === 0 ? "오늘 만기" : `만기 ${-days}일 지남`);
const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

/** 메일 내용 만들기 (순수 함수) */
export function buildAlertMail(
  to: string,
  name: string,
  alerts: { item: MyProduct; daysLeft: number }[],
  siteUrl: string,
  test = false,
): MailMessage {
  const first = alerts[0];
  const subject = test
    ? "[ALTF] 만기 알림 메일 테스트"
    : alerts.length === 1 && first
      ? `[ALTF] ${first.item.productName} 만기 ${dDay(first.daysLeft)}`
      : `[ALTF] 만기가 다가온 상품 ${alerts.length}개`;
  const lines = alerts.map(
    ({ item, daysLeft }) =>
      `- ${item.bankName} ${item.productName} · 만기일 ${item.maturityDate} (${dDay(daysLeft)}) · ${
        item.productType === "savings" ? `월 ${won(item.amount)}` : won(item.amount)
      } · 연 ${item.appliedRate}%`,
  );
  const link = `${siteUrl.replace(/\/$/, "")}/#/my`;
  const intro = test
    ? `${name}님, 만기 알림 메일이 정상적으로 도착하는지 확인하는 테스트 메일입니다.`
    : `${name}님, 가입하신 상품의 만기가 다가왔어요.`;
  const empty = "지금 만기 30일 안에 있는 상품은 없어요.";
  const footer =
    "ALTF는 정보 제공 서비스이며 상품을 추천·중개하지 않습니다. 만기 후 재예치·해지는 가입한 금융회사에서 확인하세요.\n알림을 그만 받으려면 ALTF 내 정보에서 끄세요.";
  const text = [intro, "", ...(lines.length ? lines : [empty]), "", `내 상품 보기: ${link}`, "", footer].join(
    "\n",
  );
  const html = `<div style="font-family:sans-serif;line-height:1.6">
<p>${escapeHtml(intro)}</p>
${lines.length ? `<ul>${lines.map((l) => `<li>${escapeHtml(l.slice(2))}</li>`).join("")}</ul>` : `<p>${empty}</p>`}
<p><a href="${escapeHtml(link)}">내 상품 보기</a></p>
<p style="color:#888;font-size:12px">${escapeHtml(footer).replace(/\n/g, "<br>")}</p>
</div>`;
  return { to, subject, text, html };
}

const siteUrl = () => process.env.CLIENT_URL?.split(",")[0]?.trim() || "http://localhost:5173";

async function listItems(userIds: string[]): Promise<MyProduct[]> {
  if (userIds.length === 0) return [];
  const { data, error } = await getSupabase().from("my_products").select("*").in("user_id", userIds);
  if (error) throwDatabaseError(error);
  return (data ?? []).map((row) => Object.assign(MyProduct.fromDatabase(row), { userId: row.user_id }));
}

export interface AlertRunResult {
  recipients: number;
  alerts: number;
  failed: number;
  dryRun: boolean;
}

/** 오늘 보낼 만기 알림을 모두 보냅니다. (하루 한 번 실행: npm run alerts:send) */
export async function sendDueAlerts(
  options: { today?: string; dryRun?: boolean; mailer?: Mailer } = {},
): Promise<AlertRunResult> {
  const today = options.today ?? todayInKorea();
  const db = getSupabase();
  const profiles = await db.from("profiles").select("*").eq("email_alerts", true).eq("is_active", true);
  if (profiles.error) throwDatabaseError(profiles.error);
  const people = (profiles.data ?? []).filter((p: ProfileRow) => p.email.includes("@"));
  const items = (await listItems(people.map((p) => p.id))) as (MyProduct & { userId: string })[];
  const result: AlertRunResult = { recipients: 0, alerts: 0, failed: 0, dryRun: Boolean(options.dryRun) };
  if (items.length === 0) return result;

  const logs = await db
    .from("maturity_alert_log")
    .select("*")
    .in(
      "my_product_id",
      items.map((i) => i.id),
    );
  if (logs.error) throwDatabaseError(logs.error);
  const sent = new Set(
    (logs.data ?? []).map((l) =>
      sentKey(Number(l.my_product_id), l.kind, String(l.maturity_date).slice(0, 10)),
    ),
  );
  const mailer = options.dryRun ? null : (options.mailer ?? getMailer());

  for (const person of people) {
    const planned = planAlerts(
      items.filter((i) => i.userId === person.id),
      sent,
      today,
    );
    if (planned.length === 0) continue;
    result.recipients += 1;
    result.alerts += planned.length;
    if (!mailer) continue;
    try {
      await mailer.send(buildAlertMail(person.email, person.name, planned, siteUrl()));
      const insert = await db.from("maturity_alert_log").insert(
        planned.map(({ item, kind }) => ({
          my_product_id: item.id,
          kind,
          maturity_date: item.maturityDate,
        })),
      );
      if (insert.error) throwDatabaseError(insert.error);
    } catch (error) {
      // 한 사람에게 실패해도 다른 사람에게는 계속 보냅니다. 기록하지 않았으니 다음 실행 때 다시 시도합니다.
      result.failed += 1;
      console.error(
        `[만기 알림] 발송 실패 (${person.id}): ${error instanceof Error ? error.message : error}`,
      );
    }
  }
  return result;
}

const lastTestAt = new Map<string, number>();
const TEST_INTERVAL_MS = 10 * 60 * 1000;

/** 내 정보의 [테스트 메일 받기]: 지금 내 상품 중 만기 30일 안의 상품을 담아 바로 보냅니다. (기록하지 않음, 10분에 한 번) */
export async function sendTestAlert(
  user: { id: string; email: string; name: string },
  mailer?: Mailer,
  now = Date.now(),
): Promise<{ to: string; items: number }> {
  if (!user.email.includes("@"))
    throw new HttpError(
      400,
      "계정에 이메일 주소가 없어 메일을 보낼 수 없습니다. (네이버 로그인은 이메일을 주지 않아요)",
    );
  const last = lastTestAt.get(user.id);
  if (last !== undefined && now - last < TEST_INTERVAL_MS)
    throw new HttpError(429, "테스트 메일은 10분에 한 번만 보낼 수 있습니다.");
  const sender = mailer ?? getMailer();
  const today = todayInKorea(new Date(now));
  const items = (await listItems([user.id]))
    .map((item) => ({ item, daysLeft: daysBetween(today, item.maturityDate) }))
    .filter(({ daysLeft }) => daysLeft >= -3 && daysLeft <= 30)
    .sort((a, b) => a.daysLeft - b.daysLeft);
  lastTestAt.set(user.id, now);
  try {
    await sender.send(buildAlertMail(user.email, user.name, items, siteUrl(), true));
  } catch (error) {
    lastTestAt.delete(user.id);
    throw new HttpError(502, `메일 발송 실패: ${error instanceof Error ? error.message : ""}`);
  }
  return { to: user.email, items: items.length };
}

export function resetTestLimit(): void {
  lastTestAt.clear();
}
