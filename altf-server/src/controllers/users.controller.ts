import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/users.service";
import * as alerts from "../services/maturityAlerts.service";

export const updateProfile = asyncHandler(async (req, res) => {
  res.json({ data: { user: await service.updateProfile(req.auth!.id, req.body, req.auth!.email) } });
});
export const testAlert = asyncHandler(async (req, res) => {
  res.json({ data: await alerts.sendTestAlert(req.auth!) });
});
export const deactivate = asyncHandler(async (req, res) => {
  await service.deactivateAccount(req.auth!.id);
  res.status(204).end();
});
export const list = asyncHandler(async (_req, res) => {
  res.json({ data: { users: await service.getAllUsers() } });
});
export const changeType = asyncHandler<{ userId: string }>(async (req, res) => {
  res.json({ data: { user: await service.changeUserType(req.params.userId, req.body) } });
});
