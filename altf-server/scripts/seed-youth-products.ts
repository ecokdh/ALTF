import "dotenv/config";
import { getSupabase, throwDatabaseError } from "../src/config/supabase";
import { saveManualProduct } from "../src/services/admin.service";

/**
 * 정책 상품: 청년미래적금 (취급기관 14곳)
 * 출처: 금융위원회 보도자료
 *  - 「청년미래적금 취급기관별 금리 공시」 2026-05-29  https://fsc.go.kr/no010101/87005
 *  - 「청년미래적금 출시 및 운영개시」 2026-06-22     https://www.fsc.go.kr/no010101/87158
 * 기본금리 5%(전 기관 동일), 기관별 최대 우대금리 3%p 또는 2%p, 3년 고정금리, 월 최대 50만 원 자유적립, 이자 비과세.
 * 공통 우대: 총급여 3,600만 원(종합소득 2,600만 원) 이하 0.5%p, 청년 재무상담 이수 0.2%p. 나머지는 기관별 거래 실적 우대.
 * 사용법: npm run seed:youth   (같은 은행·상품명이 있으면 새로 만들지 않고 내용을 고칩니다)
 */
const PRODUCT_NAME = "청년미래적금";
const BANKS: { bankName: string; maxPreferential: 3 | 2 }[] = [
  { bankName: "농협은행주식회사", maxPreferential: 3 },
  { bankName: "신한은행", maxPreferential: 3 },
  { bankName: "우리은행", maxPreferential: 3 },
  { bankName: "주식회사 하나은행", maxPreferential: 3 },
  { bankName: "중소기업은행", maxPreferential: 3 },
  { bankName: "국민은행", maxPreferential: 3 },
  { bankName: "우정사업본부(우체국)", maxPreferential: 3 },
  { bankName: "수협은행", maxPreferential: 2 },
  { bankName: "아이엠뱅크", maxPreferential: 2 },
  { bankName: "부산은행", maxPreferential: 2 },
  { bankName: "광주은행", maxPreferential: 2 },
  { bankName: "전북은행", maxPreferential: 2 },
  { bankName: "경남은행", maxPreferential: 2 },
  { bankName: "주식회사 카카오뱅크", maxPreferential: 2 },
];

const productFor = (bankName: string, maxPreferential: number) => ({
  productType: "savings",
  bankName,
  productName: PRODUCT_NAME,
  joinWay: "스마트폰",
  joinMember:
    "만 19~34세 청년(병역 기간 최대 6년 제외), 소득 요건 충족자. 중소기업 재직자·소상공인 등은 우대형(정부기여금 12%)",
  joinDeny: "3",
  specialCondition: [
    "기본금리 연 5%(전 취급기관 동일), 3년 고정금리",
    "1. 총급여 3,600만 원(종합소득 2,600만 원) 이하: 0.5%p",
    "2. '청년 모두를 위한 재무상담' 이수: 0.2%p",
    `3. 급여이체·카드 이용·자동이체 등 기관별 거래 실적: 나머지 (기관 최대 우대 ${maxPreferential}%p)`,
  ].join("\n"),
  maturityInterest: "",
  etcNote: [
    "정책 상품 · 출처: 금융위원회 보도자료(2026-05-29 금리 공시, 2026-06-22 출시)",
    "이자 비과세 — 비교 화면에서 과세 유형을 '비과세'로 고르세요.",
    "정부기여금(일반형 납입액의 6%, 우대형 12%)은 이자가 아니어서 예상 수령액 계산에 넣지 않았습니다.",
    "신청 기간에만 가입할 수 있습니다(1차 2026-06, 2차 2026-10 종료). 다음 모집은 공식 공지를 확인하세요.",
  ].join("\n"),
  maxLimit: 500000,
  options: [{ saveTerm: 36, interestType: "S", reserveType: "F", baseRate: 5, maxRate: 5 + maxPreferential }],
  conditions: [
    { label: "소득 우대 (총급여 3,600만 원 이하)", rate: 0.5 },
    { label: "청년 재무상담 이수", rate: 0.2 },
    { label: "은행 거래 실적 (급여이체·카드·자동이체 등, 은행마다 다름)", rate: maxPreferential - 0.7 },
  ],
});

async function main(): Promise<void> {
  const db = getSupabase();
  for (const { bankName, maxPreferential } of BANKS) {
    const existing = await db
      .from("products")
      .select("id")
      .eq("source", "manual")
      .eq("bank_name", bankName)
      .eq("product_name", PRODUCT_NAME)
      .maybeSingle();
    if (existing.error) throwDatabaseError(existing.error);
    const id = await saveManualProduct(
      existing.data ? String(existing.data.id) : null,
      productFor(bankName, maxPreferential),
    );
    console.log(
      `${existing.data ? "수정" : "등록"}: #${id} ${bankName} ${PRODUCT_NAME} (최고 ${5 + maxPreferential}%)`,
    );
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "등록 실패");
  process.exitCode = 1;
});
