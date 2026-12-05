import { getSupabase, throwDatabaseError } from "../config/supabase";
import type { EventType } from "../types/database.types";
import HttpError from "../utils/httpError";
import { numberField, objectBody } from "../utils/input";

const EVENT_TYPES: EventType[] = ["visit", "compare_run", "product_register"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 이용 이벤트 기록. 익명 방문자 번호와 종류만 저장합니다. (개인정보 없음) */
export async function recordEvent(body: unknown): Promise<void> {
  const { type, visitorId } = objectBody(body);
  if (!EVENT_TYPES.includes(type as EventType))
    throw new HttpError(400, "'type'은 visit, compare_run, product_register 중 하나여야 합니다.");
  if (typeof visitorId !== "string" || !UUID.test(visitorId))
    throw new HttpError(400, "'visitorId' 형식이 올바르지 않습니다.");
  const { error } = await getSupabase()
    .from("app_events")
    .insert({ event_type: type as EventType, visitor_id: visitorId.toLowerCase() });
  if (error) throwDatabaseError(error);
}

const rate = (part: number, whole: number) => (whole === 0 ? null : Math.round((part / whole) * 1000) / 10);

/** 관리자용 KPI (원페이저 07 목표와 함께 돌려줍니다) */
export async function getKpi(query: Record<string, unknown>) {
  const days =
    query.days === undefined ? 7 : numberField(query.days, "days", { min: 1, max: 90, integer: true });
  const { data, error } = await getSupabase().rpc("altf_kpi", { p_days: days });
  if (error) throwDatabaseError(error);
  const row = data?.[0];
  const n = (value: unknown) => Number(value ?? 0);
  const counts = {
    visitors: n(row?.visitors),
    compareVisitors: n(row?.compare_visitors),
    registerVisitors: n(row?.register_visitors),
    previousVisitors: n(row?.previous_visitors),
    returningVisitors: n(row?.returning_visitors),
  };
  return {
    days,
    counts,
    // 백분율(소수 첫째 자리). 분모가 0이면 아직 계산할 수 없어 null
    rates: {
      compareRate: rate(counts.compareVisitors, counts.visitors),
      registerRate: rate(counts.registerVisitors, counts.compareVisitors),
      returnRate: rate(counts.returningVisitors, counts.previousVisitors),
    },
    targets: { compareRate: 40, registerRate: 50, returnRate: 30 },
  };
}
