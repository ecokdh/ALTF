import asyncHandler from "../utils/asyncHandler";
import * as service from "../services/events.service";

export const record = asyncHandler(async (req, res) => {
  await service.recordEvent(req.body);
  res.status(204).end();
});
export const kpi = asyncHandler(async (req, res) => {
  res.json({ data: await service.getKpi(req.query as Record<string, unknown>) });
});
