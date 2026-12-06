jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
import { getSupabase } from "../src/config/supabase";
import type { Mailer, MailMessage } from "../src/config/mailer";
import MyProduct from "../src/models/myProduct.model";
import {
  alertKindFor,
  buildAlertMail,
  planAlerts,
  resetTestLimit,
  sendDueAlerts,
  sendTestAlert,
  todayInKorea,
} from "../src/services/maturityAlerts.service";
import { updateProfile } from "../src/services/users.service";
import { USER_A, USER_B, createFakeSupabase, sampleTables } from "./helpers/fakeSupabase";

let fake: ReturnType<typeof createFakeSupabase>;
const sent: MailMessage[] = [];
const mailer: Mailer = { send: jest.fn(async (m: MailMessage) => void sent.push(m)) };

// 내 상품 1(USER_A): 2026-03-31 시작, 12개월 → 만기 2027-03-31
const TODAY_D30 = "2027-03-10"; // 21일 전
const TODAY_D7 = "2027-03-26"; // 5일 전

beforeEach(() => {
  sent.length = 0;
  jest.clearAllMocks();
  resetTestLimit();
  fake = createFakeSupabase(sampleTables());
  fake.tables.maturity_alert_log = [];
  fake.tables.profiles!.find((p) => p.id === USER_A)!.email_alerts = true;
  jest.mocked(getSupabase).mockReturnValue(fake as unknown as ReturnType<typeof getSupabase>);
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("알림 단계와 대상 고르기", () => {
  test("만기 30~8일 전 d30, 7~1일 전 d7, 당일~3일 지남 d0, 나머지는 없음", () => {
    expect([31, 30, 8, 7, 1, 0, -3, -4].map(alertKindFor)).toEqual([
      null,
      "d30",
      "d30",
      "d7",
      "d7",
      "d0",
      "d0",
      null,
    ]);
  });

  test("이미 보낸 단계는 빼고, 만기 가까운 순", () => {
    const item = (id: number, maturity: string) =>
      new MyProduct({
        ...MyProduct.fromDatabase(fake.tables.my_products![0] as never),
        id,
        maturityDate: maturity,
      });
    const planned = planAlerts(
      [item(1, "2027-01-20"), item(2, "2027-01-05"), item(3, "2027-03-01")],
      new Set(["1|d30|2027-01-20"]),
      "2027-01-01",
    );
    expect(planned.map((p) => [p.item.id, p.kind, p.daysLeft])).toEqual([[2, "d7", 4]]);
  });

  test("한국 시간 기준 오늘 날짜", () => {
    expect(todayInKorea(new Date("2026-12-06T15:30:00Z"))).toBe("2026-12-07");
  });

  test("메일 내용: 상품 정보·링크·추천 아님 안내, HTML은 이스케이프", () => {
    const item = MyProduct.fromDatabase({
      ...fake.tables.my_products![0]!,
      product_name: "<b>적금</b>",
    } as never);
    const mail = buildAlertMail("a@example.test", "사용자A", [{ item, daysLeft: 7 }], "https://altf.example");
    expect(mail.subject).toBe("[ALTF] <b>적금</b> 만기 D-7");
    expect(mail.text).toContain("만기일 2027-03-31 (D-7)");
    expect(mail.text).toContain("https://altf.example/#/my");
    expect(mail.text).toContain("추천·중개하지 않습니다");
    expect(mail.html).toContain("&lt;b&gt;적금&lt;/b&gt;");
    expect(mail.html).not.toContain("<b>적금</b>");
  });
});

describe("sendDueAlerts", () => {
  test("알림을 켠 사람에게만, 단계마다 한 번씩 보낸다", async () => {
    expect(await sendDueAlerts({ today: TODAY_D30, mailer })).toMatchObject({
      recipients: 1,
      alerts: 1,
      failed: 0,
    });
    expect(sent.map((m) => m.to)).toEqual(["a@example.test"]);
    expect(fake.tables.maturity_alert_log).toEqual([
      expect.objectContaining({ my_product_id: 1, kind: "d30", maturity_date: "2027-03-31" }),
    ]);

    // 같은 날 다시 실행해도 보내지 않음
    expect(await sendDueAlerts({ today: TODAY_D30, mailer })).toMatchObject({ recipients: 0 });
    // 7일 전 단계는 따로 한 번
    expect(await sendDueAlerts({ today: TODAY_D7, mailer })).toMatchObject({ alerts: 1 });
    expect(sent).toHaveLength(2);
  });

  test("알림을 끈 사람·확인만 하는 실행은 보내지 않는다", async () => {
    expect(await sendDueAlerts({ today: TODAY_D30, dryRun: true, mailer })).toMatchObject({
      recipients: 1,
      dryRun: true,
    });
    fake.tables.profiles!.find((p) => p.id === USER_A)!.email_alerts = false;
    expect(await sendDueAlerts({ today: TODAY_D30, mailer })).toMatchObject({ recipients: 0 });
    expect(sent).toHaveLength(0);
    expect(fake.tables.maturity_alert_log).toHaveLength(0);
  });

  test("발송에 실패하면 기록하지 않아 다음 실행 때 다시 보낸다", async () => {
    const broken: Mailer = { send: jest.fn(async () => Promise.reject(new Error("SMTP down"))) };
    expect(await sendDueAlerts({ today: TODAY_D30, mailer: broken })).toMatchObject({ failed: 1 });
    expect(fake.tables.maturity_alert_log).toHaveLength(0);
    expect(await sendDueAlerts({ today: TODAY_D30, mailer })).toMatchObject({ alerts: 1, failed: 0 });
  });
});

describe("테스트 메일·수신 설정", () => {
  const userA = { id: USER_A, email: "a@example.test", name: "사용자A" };

  test("테스트 메일은 바로 보내고 기록하지 않으며, 10분에 한 번", async () => {
    expect(await sendTestAlert(userA, mailer, Date.parse("2027-03-10T00:00:00Z"))).toEqual({
      to: "a@example.test",
      items: 1,
    });
    expect(sent[0]!.subject).toBe("[ALTF] 만기 알림 메일 테스트");
    expect(fake.tables.maturity_alert_log).toHaveLength(0);
    await expect(sendTestAlert(userA, mailer, Date.parse("2027-03-10T00:05:00Z"))).rejects.toMatchObject({
      statusCode: 429,
    });
  });

  test("이메일이 없는 계정(네이버)은 알림을 켜거나 테스트 메일을 받을 수 없다", async () => {
    await expect(sendTestAlert({ id: USER_B, email: "", name: "B" }, mailer)).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(updateProfile(USER_B, { emailAlerts: true }, "")).rejects.toMatchObject({ statusCode: 400 });
    const off = await updateProfile(USER_B, { emailAlerts: false }, "");
    expect(off.emailAlerts).toBe(false);
    const on = await updateProfile(USER_A, { emailAlerts: true }, "a@example.test");
    expect(on.emailAlerts).toBe(true);
    await expect(updateProfile(USER_A, { emailAlerts: "yes" }, "a@example.test")).rejects.toMatchObject({
      statusCode: 400,
    });
  });
});
