import { getSupabase, throwDatabaseError } from "../config/supabase";
import ProductRequest from "../models/productRequest.model";
import type { ProductRequestInsert, ProductType, RequestStatus } from "../types/database.types";
import HttpError from "../utils/httpError";
import { numberField, numericId, objectBody, textField } from "../utils/input";

const STATUSES: RequestStatus[] = ["pending", "approved", "rejected"];

/**
 * 제보 입력 검증.
 * - correction(정정 요청): productId 필수. 상품 이름·은행·종류는 DB 값으로 채웁니다.
 * - new(새 상품 제보): 은행·상품명·종류·기간·금리를 사용자가 입력합니다.
 */
export async function parseRequestInput(body: unknown): Promise<Omit<ProductRequestInsert, "submitter_id">> {
  const input = objectBody(body);
  const kind = input.kind;
  if (kind !== "new" && kind !== "correction")
    throw new HttpError(400, "'kind'는 new 또는 correction이어야 합니다.");
  const content = textField(input.content, "content", true, 1000);
  const optionalNumber = (value: unknown, field: string, opts: Parameters<typeof numberField>[2]) =>
    value === undefined || value === null || value === "" ? null : numberField(value, field, opts);
  const saveTerm = optionalNumber(input.saveTerm, "saveTerm", { min: 1, max: 120, integer: true });
  const rateValue = optionalNumber(input.rate, "rate", { min: 0, max: 100 });
  const rate = rateValue === null ? null : Math.round(rateValue * 100) / 100;

  if (kind === "correction") {
    if (input.productId === undefined || input.productId === null)
      throw new HttpError(400, "정정할 상품(productId)을 선택하세요.");
    const productId = numericId(String(input.productId));
    const { data, error } = await getSupabase()
      .from("products")
      .select("id, product_type, bank_name, product_name")
      .eq("id", productId)
      .eq("is_published", true)
      .maybeSingle();
    if (error) throwDatabaseError(error);
    if (!data) throw new HttpError(404, "상품을 찾을 수 없습니다.");
    return {
      kind,
      product_id: productId,
      product_type: data.product_type,
      bank_name: data.bank_name,
      product_name: data.product_name,
      save_term: saveTerm,
      rate,
      content,
    };
  }

  const productType = input.productType as ProductType;
  if (productType !== "deposit" && productType !== "savings")
    throw new HttpError(400, "'productType'은 deposit 또는 savings여야 합니다.");
  if (saveTerm === null || rate === null)
    throw new HttpError(400, "새 상품 제보에는 기간과 금리가 필요합니다.");
  return {
    kind,
    product_id: null,
    product_type: productType,
    bank_name: textField(input.bankName, "bankName", true, 100),
    product_name: textField(input.productName, "productName", true, 200),
    save_term: saveTerm,
    rate,
    content,
  };
}

export async function createRequest(userId: string, body: unknown): Promise<ProductRequest> {
  const values = await parseRequestInput(body);
  const { data, error } = await getSupabase()
    .from("product_requests")
    .insert({ ...values, submitter_id: userId })
    .select("*")
    .single();
  if (error) throwDatabaseError(error);
  return ProductRequest.fromDatabase(data!);
}

/** 내가 보낸 제보 (처리 결과 확인용) */
export async function listMyRequests(userId: string): Promise<ProductRequest[]> {
  const { data, error } = await getSupabase()
    .from("product_requests")
    .select("*")
    .eq("submitter_id", userId)
    .order("created_at", { ascending: false });
  if (error) throwDatabaseError(error);
  return (data ?? []).map((row) => ProductRequest.fromDatabase(row));
}

/** 관리자용 제보 목록 (상태로 거르기, 제보자 이름 포함) */
export async function listRequests(query: Record<string, unknown>): Promise<ProductRequest[]> {
  const status = query.status;
  if (status !== undefined && !STATUSES.includes(status as RequestStatus))
    throw new HttpError(400, "'status'는 pending, approved, rejected 중 하나여야 합니다.");
  const db = getSupabase();
  let request = db.from("product_requests").select("*");
  if (status) request = request.eq("status", status as RequestStatus);
  const { data, error } = await request.order("created_at", { ascending: false });
  if (error) throwDatabaseError(error);
  const rows = data ?? [];
  if (rows.length === 0) return [];
  const users = await db
    .from("profiles")
    .select("id, name")
    .in("id", [...new Set(rows.map((row) => row.submitter_id))]);
  if (users.error) throwDatabaseError(users.error);
  const names = new Map((users.data ?? []).map((user) => [user.id, user.name]));
  return rows.map((row) => ProductRequest.fromDatabase(row, names.get(row.submitter_id) ?? "(알 수 없음)"));
}

const noteField = (body: unknown) => textField(objectBody(body ?? {}).note, "note", false, 500);

/** 승인: SQL 함수 하나(트랜잭션)에서 행 잠금 → 상품 생성 → 상태 변경. 새 상품이면 만든 상품 id를 돌려줍니다. */
export async function approveRequest(id: string, reviewerId: string, body: unknown) {
  const requestId = numericId(id);
  const { data, error } = await getSupabase().rpc("altf_approve_request", {
    p_request_id: requestId,
    p_reviewer_id: reviewerId,
    p_note: noteField(body),
  });
  if (error) throwDatabaseError(error);
  return {
    id: requestId,
    status: "approved" as const,
    createdProductId: data === null ? null : Number(data),
  };
}

/** 거절: 대기 중인 제보만 거절할 수 있습니다. (조건부 update로 이미 처리된 제보는 건드리지 않음) */
export async function rejectRequest(id: string, reviewerId: string, body: unknown) {
  const requestId = numericId(id);
  const { data, error } = await getSupabase()
    .from("product_requests")
    .update({
      status: "rejected",
      admin_note: noteField(body),
      reviewed_by: reviewerId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", requestId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) throwDatabaseError(error);
  if (!data) throw new HttpError(409, "대기 중인 제보가 아니거나 찾을 수 없습니다.");
  return { id: requestId, status: "rejected" as const };
}
