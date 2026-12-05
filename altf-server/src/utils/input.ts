import HttpError from "./httpError";

// 요청 본문은 unknown으로 받고, 필드마다 형식과 길이를 검사한 뒤 사용합니다.
export function objectBody(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new HttpError(400, "JSON 객체를 입력하세요.");
  return value as Record<string, unknown>;
}
export function textField(value: unknown, field: string, required = false, max = 2000): string {
  if (value === undefined || value === null) {
    if (required) throw new HttpError(400, `'${field}' is required`);
    return "";
  }
  if (typeof value !== "string" || value.trim().length > max || (required && !value.trim())) {
    throw new HttpError(400, `'${field}' 값이 올바르지 않습니다.`);
  }
  return value.trim();
}
// 금액·기간·금리처럼 숫자로 받아야 하는 값을 검사합니다. 문자열 "300000"도 허용합니다.
export function numberField(
  value: unknown,
  field: string,
  { min = -Infinity, max = Infinity, integer = false } = {},
): number {
  const num = typeof value === "string" && value.trim() ? Number(value) : value;
  if (
    typeof num !== "number" ||
    !Number.isFinite(num) ||
    num < min ||
    num > max ||
    (integer && !Number.isInteger(num))
  ) {
    throw new HttpError(400, `'${field}' 값이 올바르지 않습니다.`);
  }
  return num;
}
export function numericId(value: string): number {
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))
    throw new HttpError(400, "ID는 양의 정수여야 합니다.");
  return Number(value);
}
export function uuid(value: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))
    throw new HttpError(400, "사용자 ID가 올바르지 않습니다.");
  return value;
}
