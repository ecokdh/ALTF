import "dotenv/config";
import { getSupabase, throwDatabaseError } from "../src/config/supabase";

// 첫 관리자 지정용: 회원가입한 뒤 실행합니다.
// 사용법: npm run change-user-type -- <이메일> <user|admin>
async function main(): Promise<void> {
  const [email, role] = process.argv.slice(2);
  if (!email || (role !== "user" && role !== "admin"))
    throw new Error("사용법: npm run change-user-type -- <이메일> <user|admin>");
  const db = getSupabase();
  const { data, error } = await db.from("profiles").select("id").eq("email", email.trim().toLowerCase());
  if (error) throwDatabaseError(error);
  if (!data || data.length !== 1)
    throw new Error("해당 이메일의 프로필 한 개가 필요합니다. 먼저 회원가입하세요.");
  const result = await db.rpc("set_altf_user_type", { p_user_id: data[0]!.id, p_user_type: role });
  if (result.error) throwDatabaseError(result.error);
  console.log(`사용자 역할을 ${role}(으)로 변경했습니다.`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "역할 변경 실패");
  process.exitCode = 1;
});
