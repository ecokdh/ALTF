import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/requests.service";

// 제보자·검토자는 요청 본문이 아니라 토큰으로 확인한 req.auth.id를 사용합니다.
export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.createRequest(req.auth!.id, req.body) });
});
export const mine = asyncHandler(async (req, res) => {
  res.json({ data: await service.listMyRequests(req.auth!.id) });
});
export const list = asyncHandler(async (req, res) => {
  res.json({ data: await service.listRequests(req.query as Record<string, unknown>) });
});
export const approve = asyncHandler<{ id: string }>(async (req, res) => {
  res.json({ data: await service.approveRequest(req.params.id, req.auth!.id, req.body) });
});
export const reject = asyncHandler<{ id: string }>(async (req, res) => {
  res.json({ data: await service.rejectRequest(req.params.id, req.auth!.id, req.body) });
});
