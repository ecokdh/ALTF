import asyncHandler from "../utils/asyncHandler";

// 가입·로그인·로그아웃은 브라우저의 Supabase Auth SDK가 담당하고,
// 서버는 토큰을 검증한 결과(앱 프로필)만 알려 줍니다.
export const me = asyncHandler(async (req, res) => {
  res.json({ data: { user: req.auth } });
});
