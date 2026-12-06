import { getSupabase, throwDatabaseError } from "../config/supabase";
import { profileResponse, type AppUser } from "../types/auth.types";
import HttpError from "../utils/httpError";
import { objectBody, textField, uuid } from "../utils/input";

/** 프로필 사진은 http(s) 주소만 허용합니다. (javascript: 같은 주소로 화면에 스크립트가 들어오지 않게) */
export function avatarField(value: unknown): string {
  const avatar = textField(value, "avatar", false, 500);
  if (avatar && !/^https?:\/\/\S+$/i.test(avatar))
    throw new HttpError(400, "프로필 사진은 http(s)로 시작하는 주소여야 합니다.");
  return avatar;
}

/** 내 정보 수정: 이름·프로필 사진·만기 알림 메일 수신만 바꿀 수 있습니다. (역할·이메일은 바꿀 수 없음) */
export async function updateProfile(id: string, body: unknown, email = ""): Promise<AppUser> {
  const input = objectBody(body);
  const update: { name?: string; avatar?: string; email_alerts?: boolean } = {};
  if (input.name !== undefined) {
    const name = textField(input.name, "name", true, 80);
    if (name.length < 2) throw new HttpError(400, "이름은 최소 2자입니다.");
    update.name = name;
  }
  if (input.avatar !== undefined) update.avatar = avatarField(input.avatar);
  if (input.emailAlerts !== undefined) {
    if (typeof input.emailAlerts !== "boolean")
      throw new HttpError(400, "'emailAlerts'는 true 또는 false여야 합니다.");
    if (input.emailAlerts && !email.includes("@"))
      throw new HttpError(
        400,
        "계정에 이메일 주소가 없어 알림 메일을 받을 수 없습니다. (네이버 로그인은 이메일을 주지 않아요)",
      );
    update.email_alerts = input.emailAlerts;
  }
  if (!Object.keys(update).length)
    throw new HttpError(400, "수정할 이름, 프로필 사진 또는 알림 설정을 입력하세요.");
  const { data, error } = await getSupabase()
    .from("profiles")
    .update(update)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throwDatabaseError(error);
  return profileResponse(data!);
}

/** 계정 비활성화: 앱 접근을 막습니다. 마지막 관리자는 비활성화할 수 없습니다. (SQL 함수에서 잠금 후 검사) */
export async function deactivateAccount(id: string): Promise<void> {
  const { error } = await getSupabase().rpc("deactivate_altf_account", { p_user_id: id });
  if (error) throwDatabaseError(error);
}

/** 관리자용 회원 목록 (활성 회원, 최근 가입 순) */
export async function getAllUsers(): Promise<AppUser[]> {
  const { data, error } = await getSupabase()
    .from("profiles")
    .select("*")
    .eq("is_active", true)
    .order("created_at", { ascending: false });
  if (error) throwDatabaseError(error);
  return (data ?? []).map(profileResponse);
}

/** 관리자용 역할 변경. 마지막 관리자 보호는 SQL 함수가 테이블 잠금으로 처리합니다. */
export async function changeUserType(id: string, body: unknown): Promise<AppUser> {
  const { userType } = objectBody(body);
  if (userType !== "user" && userType !== "admin")
    throw new HttpError(400, "userType은 user 또는 admin이어야 합니다.");
  const { data, error } = await getSupabase().rpc("set_altf_user_type", {
    p_user_id: uuid(id),
    p_user_type: userType,
  });
  if (error) throwDatabaseError(error);
  const row = data?.[0];
  if (!row) throw new HttpError(404, "사용자를 찾을 수 없습니다.");
  return profileResponse(row);
}
