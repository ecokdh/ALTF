import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/products.service";

// 컨트롤러는 요청에서 값을 꺼내 서비스에 넘기고, 응답 형식({ data })만 맞춥니다.
export const list = asyncHandler(async (req, res) => {
  res.json({ data: await service.listProducts(req.query as Record<string, unknown>) });
});
export const banks = asyncHandler(async (_req, res) => {
  res.json({ data: await service.listBanks() });
});
export const get = asyncHandler<{ id: string }>(async (req, res) => {
  res.json({ data: await service.getProductById(req.params.id) });
});
export const source = asyncHandler(async (_req, res) => {
  res.json({ data: await service.getSourceStatus() });
});
export const popular = asyncHandler(async (req, res) => {
  res.json({ data: await service.listPopular(req.query as Record<string, unknown>) });
});
