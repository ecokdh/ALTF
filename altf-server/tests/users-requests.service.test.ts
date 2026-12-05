jest.mock("../src/config/supabase", () => ({
  ...jest.requireActual("../src/config/supabase"),
  getSupabase: jest.fn(),
}));
import { getSupabase } from "../src/config/supabase";
import * as users from "../src/services/users.service";
import * as requests from "../src/services/requests.service";
import { listPopular } from "../src/services/products.service";
import { createFakeSupabase, sampleTables, USER_A, USER_B } from "./helpers/fakeSupabase";

let fake: ReturnType<typeof createFakeSupabase>;
beforeEach(() => {
  fake = createFakeSupabase(sampleTables());
  jest.mocked(getSupabase).mockReturnValue(fake as unknown as ReturnType<typeof getSupabase>);
});

describe("내 정보", () => {
  test("이름·프로필 사진을 바꾸고 camelCase 프로필을 돌려준다", async () => {
    const user = await users.updateProfile(USER_A, { name: " 새이름 ", avatar: "https://img.example/a.png" });
    expect(user).toMatchObject({
      id: USER_A,
      name: "새이름",
      avatar: "https://img.example/a.png",
      userType: "user",
    });
  });

  test("역할은 이 API로 바꿀 수 없고, 잘못된 값은 400", async () => {
    await users.updateProfile(USER_A, { name: "새이름", userType: "admin" });
    expect(fake.tables.profiles!.find((p) => p.id === USER_A)!.user_type).toBe("user");
    await expect(users.updateProfile(USER_A, {})).rejects.toMatchObject({ statusCode: 400 });
    await expect(users.updateProfile(USER_A, { name: "a" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(users.updateProfile(USER_A, { avatar: "javascript:alert(1)" })).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  test("계정 비활성화·역할 변경은 SQL 함수(잠금)로 처리한다", async () => {
    await users.deactivateAccount(USER_A);
    expect(fake.rpc).toHaveBeenCalledWith("deactivate_altf_account", { p_user_id: USER_A });

    fake.rpc.mockResolvedValueOnce({
      data: [{ ...fake.tables.profiles![0], user_type: "admin" }],
      error: null,
    } as never);
    expect((await users.changeUserType(USER_A, { userType: "admin" })).userType).toBe("admin");
    await expect(users.changeUserType(USER_A, { userType: "owner" })).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(users.changeUserType("not-uuid", { userType: "admin" })).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  test("회원 목록은 활성 회원만", async () => {
    fake.tables.profiles![0]!.is_active = false;
    expect((await users.getAllUsers()).map((u) => u.id)).toEqual([USER_B]);
  });
});

describe("제보", () => {
  test("정정 요청은 상품 이름을 DB 값으로 채운다", async () => {
    const created = await requests.createRequest(USER_A, {
      kind: "correction",
      productId: 2,
      productName: "가짜",
      content: "우대조건이 바뀌었어요",
    });
    expect(created).toMatchObject({
      kind: "correction",
      productId: 2,
      bankName: "B저축은행",
      productName: "상품 2",
      status: "pending",
    });
    expect(created).not.toHaveProperty("submitterId");
    expect(fake.tables.product_requests!.at(-1)!.submitter_id).toBe(USER_A);
  });

  test("새 상품 제보는 기간·금리가 필요하고, 잘못된 입력은 400·404", async () => {
    const created = await requests.createRequest(USER_A, {
      kind: "new",
      productType: "savings",
      bankName: "F은행",
      productName: "F 적금",
      saveTerm: "12",
      rate: "3.456",
      content: "새 상품",
    });
    expect(created).toMatchObject({ productId: null, saveTerm: 12, rate: 3.46 });
    await expect(
      requests.createRequest(USER_A, {
        kind: "new",
        productType: "savings",
        bankName: "F",
        productName: "F",
        content: "x",
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(requests.createRequest(USER_A, { kind: "correction", content: "x" })).rejects.toMatchObject({
      statusCode: 400,
    });
    await expect(
      requests.createRequest(USER_A, { kind: "correction", productId: 4, content: "x" }),
    ).rejects.toMatchObject({ statusCode: 404 });
    await expect(requests.createRequest(USER_A, { kind: "spam", content: "x" })).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  test("내 제보만 보이고, 관리자 목록에는 제보자 이름이 붙는다", async () => {
    expect((await requests.listMyRequests(USER_A)).map((r) => r.id)).toEqual([1]);
    const all = await requests.listRequests({ status: "pending" });
    expect(all).toEqual([expect.objectContaining({ id: 1, submitterName: "사용자A" })]);
    await expect(requests.listRequests({ status: "foo" })).rejects.toMatchObject({ statusCode: 400 });
  });

  test("승인은 SQL 함수로, 거절은 대기 중인 제보만", async () => {
    fake.rpc.mockResolvedValueOnce({ data: 15, error: null } as never);
    expect(await requests.approveRequest("1", USER_B, { note: "반영" })).toEqual({
      id: 1,
      status: "approved",
      createdProductId: 15,
    });
    expect(fake.rpc).toHaveBeenCalledWith("altf_approve_request", {
      p_request_id: 1,
      p_reviewer_id: USER_B,
      p_note: "반영",
    });

    expect(await requests.rejectRequest("1", USER_B, { note: "확인 불가" })).toEqual({
      id: 1,
      status: "rejected",
    });
    expect(fake.tables.product_requests![0]).toMatchObject({
      status: "rejected",
      admin_note: "확인 불가",
      reviewed_by: USER_B,
    });
    await expect(requests.rejectRequest("2", USER_B, {})).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe("인기 상품", () => {
  test("SQL 집계 순서대로 상품 정보와 담은 사람 수를 붙이고, 숨긴 상품은 뺀다", async () => {
    fake.rpc.mockResolvedValueOnce({
      data: [
        { product_id: 2, holders: 3 },
        { product_id: 4, holders: 2 },
        { product_id: 1, holders: 1 },
      ],
      error: null,
    } as never);
    const popular = await listPopular({});
    expect(popular.map((p) => [p.id, p.holders])).toEqual([
      [2, 3],
      [1, 1],
    ]);
    expect(fake.rpc).toHaveBeenCalledWith("altf_popular_products", { p_limit: 5 });
    await expect(listPopular({ limit: "50" })).rejects.toMatchObject({ statusCode: 400 });
  });
});
