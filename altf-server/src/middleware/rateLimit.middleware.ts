import type { RequestHandler } from "express";
import HttpError from "../utils/httpError";

/**
 * 간단한 요청 횟수 제한 (서버 메모리 기준, IP별 고정 창)
 * 로그인 없이 부를 수 있는 이벤트 기록 API에 반복 호출이 몰리지 않게 막습니다.
 * 서버가 여러 대이거나 재시작하면 횟수가 초기화되는 단순한 방식입니다.
 */
export function rateLimit({ limit, windowMs }: { limit: number; windowMs: number }): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req, _res, next) => {
    const now = Date.now();
    const key = req.ip ?? "unknown";
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      // 오래된 기록이 쌓이지 않도록 가끔 정리합니다.
      if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      return next();
    }
    entry.count += 1;
    if (entry.count > limit)
      return next(new HttpError(429, "요청이 너무 많습니다. 잠시 후 다시 시도하세요."));
    next();
  };
}
