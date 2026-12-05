import { numberField, numericId, textField } from "../src/utils/input";

describe("입력 검증", () => {
  test("numberField는 숫자 문자열을 숫자로 바꾼다", () => {
    expect(numberField("300000", "amount", { min: 1, integer: true })).toBe(300000);
  });
  test("numberField는 범위·정수 조건을 어기면 400 에러", () => {
    expect(() => numberField(0, "amount", { min: 1 })).toThrow("amount");
    expect(() => numberField(1.5, "months", { integer: true })).toThrow("months");
    expect(() => numberField("abc", "rate")).toThrow("rate");
  });
  test("textField는 필수값 누락을 잡는다", () => {
    expect(() => textField(undefined, "name", true)).toThrow("'name' is required");
    expect(textField("  예금  ", "name")).toBe("예금");
  });
  test("numericId는 양의 정수만 허용한다", () => {
    expect(numericId("12")).toBe(12);
    expect(() => numericId("0")).toThrow();
    expect(() => numericId("1a")).toThrow();
  });
});
