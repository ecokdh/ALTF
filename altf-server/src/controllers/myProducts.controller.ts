import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/myProducts.service";

// 모든 작업은 토큰으로 확인한 req.auth.id 기준입니다. (다른 사람의 기록은 조회·수정 불가)
export const list = asyncHandler(async (req, res) => {
  res.json({ data: await service.listMyProducts(req.auth!.id) });
});
export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.createMyProduct(req.auth!.id, req.body) });
});
export const update = asyncHandler<{ id: string }>(async (req, res) => {
  res.json({ data: await service.updateMyProduct(req.auth!.id, req.params.id, req.body) });
});
export const remove = asyncHandler<{ id: string }>(async (req, res) => {
  await service.deleteMyProduct(req.auth!.id, req.params.id);
  res.status(204).end();
});
