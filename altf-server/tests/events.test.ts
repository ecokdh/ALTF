jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
import request from "supertest";
import createApp from "../src/app";
import { getSupabase } from "../src/config/supabase";
import { getKpi, recordEvent } from "../src/services/events.service";
import { createFakeSupabase } from "./helpers/fakeSupabase";

const VISITOR = "12345678-1234-4123-8123-123456789abc";
let fake: ReturnType<typeof createFakeSupabase>;
beforeEach(() => {
  fake = createFakeSupabase({ app_events: [] });
  jest.mocked(getSupabase).mockReturnValue(fake as unknown as ReturnType<typeof getSupabase>);
});

describe("이용 이벤트 기록", () => {
  test("익명 방문자 번호와 종류만 저장한다", async () => {
    await recordEvent({ type: "compare_run", visitorId: VISITOR.toUpperCase(), email: "x@example.com" });
    expect(fake.tables.app_events).toEqual([
      expect.objectContaining({ event_type: "compare_run", visitor_id: VISITOR }),
    ]);
    expect(fake.tables.app_events![0]).not.toHaveProperty("email");
  });

  test("정해진 종류·형식이 아니면 400", async () => {
    await expect(recordEvent({ type: "click", visitorId: VISITOR })).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(recordEvent({ type: "visit", visitorId: "abc" })).rejects.toMatchObject({ statusCode: 400 });
  });

  test("로그인 없이 POST /api/events → 204, 1분에 60번을 넘으면 429", async () => {
    const app = createApp();
    const send = () => request(app).post("/api/events").send({ type: "visit", visitorId: VISITOR });
    expect((await send()).status).toBe(204);
    for (let i = 0; i < 59; i++) await send();
    const blocked = await send();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.message).toContain("요청이 너무 많습니다");
  });
});

describe("KPI", () => {
  test("SQL 집계를 비율로 바꾸고 원페이저 목표와 함께 돌려준다", async () => {
    fake.rpc.mockResolvedValueOnce({
      data: [
        {
          visitors: 20,
          compare_visitors: 9,
          register_visitors: 5,
          previous_visitors: 10,
          returning_visitors: 3,
        },
      ],
      error: null,
    } as never);
    expect(await getKpi({})).toEqual({
      days: 7,
      counts: {
        visitors: 20,
        compareVisitors: 9,
        registerVisitors: 5,
        previousVisitors: 10,
        returningVisitors: 3,
      },
      rates: { compareRate: 45, registerRate: 55.6, returnRate: 30 },
      targets: { compareRate: 40, registerRate: 50, returnRate: 30 },
    });
    expect(fake.rpc).toHaveBeenCalledWith("altf_kpi", { p_days: 7 });
  });

  test("방문자가 없으면 비율은 null, 기간은 1~90일", async () => {
    fake.rpc.mockResolvedValueOnce({ data: [], error: null } as never);
    expect((await getKpi({ days: "30" })).rates).toEqual({
      compareRate: null,
      registerRate: null,
      returnRate: null,
    });
    await expect(getKpi({ days: "365" })).rejects.toMatchObject({ statusCode: 400 });
  });
});
