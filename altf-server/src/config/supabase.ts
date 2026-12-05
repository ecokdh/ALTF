import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/database.types";
import HttpError from "../utils/httpError";

let client: SupabaseClient<Database> | undefined;

export function getSupabase(): SupabaseClient<Database> {
  if (client) return client;
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !key || url.includes("your-project-ref") || key.includes("replace_with")) {
    throw new Error("서버의 SUPABASE_URL과 SUPABASE_SECRET_KEY를 설정하세요.");
  }
  // 서버는 사용자 로그인 세션을 보관·갱신하지 않습니다. (Secret key로 DB에 접근)
  client = createClient<Database>(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  return client;
}

/** DB 오류를 사용자에게 보여줄 HTTP 오류로 바꿉니다. 원문 메시지는 서버 로그에만 남깁니다. */
export function throwDatabaseError(error: { code?: string; message: string }): never {
  // SQL 함수가 raise한 업무 오류 코드 → 사용자에게 보여줄 메시지
  const known: [string, number, string][] = [
    ["INVALID_SYNC_PAYLOAD", 400, "동기화 데이터 형식이 올바르지 않습니다."],
    ["INVALID_PRODUCT_PAYLOAD", 400, "상품 데이터 형식이 올바르지 않습니다."],
    ["PRODUCT_NOT_FOUND", 404, "상품을 찾을 수 없습니다."],
    [
      "NOT_MANUAL_PRODUCT",
      400,
      "공시 상품은 직접 수정할 수 없습니다. 노출 여부와 우대조건만 바꿀 수 있습니다.",
    ],
    ["USER_NOT_FOUND", 404, "사용자를 찾을 수 없습니다."],
    ["INACTIVE_USER", 400, "비활성화된 사용자입니다."],
    ["LAST_ADMIN", 409, "마지막 관리자는 일반 사용자로 바꾸거나 비활성화할 수 없습니다."],
    ["INVALID_USER_TYPE", 400, "userType은 user 또는 admin이어야 합니다."],
    ["REVIEWER_NOT_ADMIN", 403, "관리자만 제보를 승인할 수 있습니다."],
    ["REQUEST_NOT_FOUND", 404, "제보를 찾을 수 없습니다."],
    ["REQUEST_NOT_PENDING", 409, "이미 처리된 제보입니다."],
  ];
  const match = known.find(([code]) => error.message.includes(code));
  if (match) throw new HttpError(match[1], match[2]);
  // 23514: CHECK 제약 위반, 23505: 중복, 22P02: 형식 오류 → 입력 문제
  if (error.code === "23514" || error.code === "22P02")
    throw new HttpError(400, "입력값이 허용 범위를 벗어났습니다.");
  if (error.code === "23505") throw new HttpError(409, "이미 같은 데이터가 있습니다.");
  console.error("[Supabase]", error.code ?? "request", error.message);
  throw new HttpError(503, "Supabase DB 요청에 실패했습니다.");
}
