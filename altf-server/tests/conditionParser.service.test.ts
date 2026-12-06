import {
  readSuggestion,
  suggestConditions,
  type TextResponder,
} from "../src/services/conditionParser.service";

const respond = (body: unknown) => {
  const create = jest.fn(async () => ({ output_text: JSON.stringify(body) }));
  return { client: { responses: { create } } as unknown as TextResponder, create };
};

describe("AI 응답 검증 (readSuggestion)", () => {
  test("영업점장 재량·기본 우대·특판처럼 고객이 채울 수 없는 항목은 빼고 skipped로 옮긴다", () => {
    const result = readSuggestion(
      JSON.stringify({
        conditions: [
          { label: "비대면 가입", rate: 0.1 },
          { label: "영업점장 재량", rate: 0.15 },
          { label: "기본 우대금리", rate: 0.1 },
          { label: "12개월 특판", rate: 0.5 },
        ],
        skipped: ["금리쿠폰"],
        maxTotal: null,
      }),
      "m",
    );
    expect(result.conditions).toEqual([{ label: "비대면 가입", rate: 0.1 }]);
    expect(result.skipped).toEqual([
      "영업점장 재량 (고객이 채울 수 없는 우대)",
      "기본 우대금리 (고객이 채울 수 없는 우대)",
      "12개월 특판 (고객이 채울 수 없는 우대)",
      "금리쿠폰",
    ]);
  });

  test("조건·가산 금리를 검증해 돌려주고 소수 둘째 자리로 맞춘다", () => {
    const result = readSuggestion(
      JSON.stringify({
        conditions: [
          { label: " 급여이체 실적 ", rate: 0.7 },
          { label: "카드 결제 10만 원 이상", rate: 0.3333 },
        ],
        skipped: ["금리쿠폰 (숫자 없음)"],
        maxTotal: 1.4,
      }),
      "model-x",
    );
    expect(result).toEqual({
      conditions: [
        { label: "급여이체 실적", rate: 0.7 },
        { label: "카드 결제 10만 원 이상", rate: 0.33 },
      ],
      skipped: ["금리쿠폰 (숫자 없음)"],
      maxTotal: 1.4,
      exceedsMax: false,
      model: "model-x",
    });
  });

  test("0 이하 금리는 빼고, 합계가 원문 상한을 넘으면 알린다", () => {
    const result = readSuggestion(
      JSON.stringify({
        conditions: [
          { label: "급여이체", rate: 1 },
          { label: "마케팅 동의", rate: 0 },
          { label: "카드", rate: 1 },
        ],
        skipped: [],
        maxTotal: 1.5,
      }),
      "m",
    );
    expect(result.conditions.map((c) => c.label)).toEqual(["급여이체", "카드"]);
    expect(result.exceedsMax).toBe(true);
  });

  test("JSON이 아니거나 금리가 범위를 벗어나면 502", () => {
    expect(() => readSuggestion("not json", "m")).toThrow(expect.objectContaining({ statusCode: 502 }));
    expect(() =>
      readSuggestion(
        JSON.stringify({ conditions: [{ label: "x", rate: 50 }], skipped: [], maxTotal: null }),
        "m",
      ),
    ).toThrow(expect.objectContaining({ statusCode: 502 }));
  });
});

describe("suggestConditions", () => {
  test("원문을 구조화 출력(JSON 스키마) 요청으로 보내고 결과를 돌려준다", async () => {
    const { client, create } = respond({
      conditions: [{ label: "급여이체", rate: 0.7 }],
      skipped: [],
      maxTotal: null,
    });
    const result = await suggestConditions("가.급여/연금 이체:연 0.7%p", client, "model-x");
    expect(result.conditions).toEqual([{ label: "급여이체", rate: 0.7 }]);
    const body = (create.mock.calls[0] as unknown[])[0] as {
      model: string;
      input: string;
      text: { format: { type: string; strict: boolean } };
    };
    expect(body.model).toBe("model-x");
    expect(body.input).toContain("급여/연금 이체");
    expect(body.text.format).toMatchObject({ type: "json_schema", strict: true });
  });

  test("원문이 비어 있으면 AI를 부르지 않고 400", async () => {
    const { client, create } = respond({});
    await expect(suggestConditions("  ", client)).rejects.toMatchObject({ statusCode: 400 });
    expect(create).not.toHaveBeenCalled();
  });

  test("인증키가 없으면 503", async () => {
    const previous = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    try {
      await expect(suggestConditions("급여이체 0.1%p")).rejects.toMatchObject({ statusCode: 503 });
    } finally {
      if (previous !== undefined) process.env.OPENAI_API_KEY = previous;
    }
  });

  test("AI 서버 오류는 502로 감싼다", async () => {
    const client = {
      responses: { create: jest.fn(async () => Promise.reject(new Error("network"))) },
    } as unknown as TextResponder;
    await expect(suggestConditions("급여이체 0.1%p", client)).rejects.toMatchObject({ statusCode: 502 });
  });
});
