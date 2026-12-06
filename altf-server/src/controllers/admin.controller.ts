import asyncHandler from "../utils/asyncHandler";
import * as admin from "../services/admin.service";
import * as conditionBatch from "../services/conditionBatch.service";
import * as conditionParser from "../services/conditionParser.service";

export const listProducts = asyncHandler(async (req, res) => {
  res.json({ data: await conditionBatch.listAdminProducts(req.query as Record<string, unknown>) });
});
export const createProduct = asyncHandler(async (req, res) => {
  const id = await admin.saveManualProduct(null, req.body);
  res.status(201).json({ data: { id } });
});
export const updateProduct = asyncHandler<{ id: string }>(async (req, res) => {
  res.json({ data: { id: await admin.saveManualProduct(req.params.id, req.body) } });
});
export const deleteProduct = asyncHandler<{ id: string }>(async (req, res) => {
  await admin.deleteManualProduct(req.params.id);
  res.status(204).end();
});
export const setPublished = asyncHandler<{ id: string }>(async (req, res) => {
  res.json({ data: await admin.setPublished(req.params.id, req.body) });
});
export const replaceConditions = asyncHandler<{ id: string }>(async (req, res) => {
  res.json({ data: { saved: await admin.replaceConditions(req.params.id, req.body) } });
});
export const suggestConditions = asyncHandler<{ id: string }>(async (req, res) => {
  res.json({ data: await conditionParser.suggestForProduct(req.params.id) });
});
export const refreshFss = asyncHandler(async (_req, res) => {
  res.json({ data: await admin.refreshFss() });
});
export const conditionBatchStatus = asyncHandler(async (_req, res) => {
  res.json({ data: await conditionBatch.getBatchStatus() });
});
export const startConditionBatch = asyncHandler(async (_req, res) => {
  res.status(202).json({ data: await conditionBatch.startBatch() });
});
