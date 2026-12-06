import "dotenv/config";
import OpenAI from "openai";
import { DEFAULT_MODEL, suggestConditions } from "../src/services/conditionParser.service";
import { getProductById } from "../src/services/products.service";

// 우대조건 AI 분석이 실제로 되는지 확인합니다. (저장하지 않음)
// 사용법: npm run ai:check -- <상품 번호>   (번호를 빼면 모델 목록만 확인)
async function main(): Promise<void> {
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY?.trim() });
  const model = process.env.OPENAI_MODEL?.trim() || DEFAULT_MODEL;
  const models: string[] = [];
  for await (const m of client.models.list()) models.push(m.id);
  console.log(
    `[OpenAI] 쓸 수 있는 모델 ${models.length}개, 설정 모델 ${model}: ${models.includes(model) ? "있음" : "없음"}`,
  );
  console.log(
    models
      .filter((id) => /^gpt-(5\.4|6)/.test(id))
      .sort()
      .join(", "),
  );
  const id = process.argv[2];
  if (!id) return;
  const product = await getProductById(id, { includeHidden: true });
  console.log(`\n[상품] ${product.bankName} ${product.productName}\n[원문]\n${product.specialCondition}\n`);
  const started = Date.now();
  const result = await suggestConditions(product.specialCondition);
  console.log(`[AI 초안] ${((Date.now() - started) / 1000).toFixed(1)}초, ${result.model}`);
  console.log(JSON.stringify(result, null, 2));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
