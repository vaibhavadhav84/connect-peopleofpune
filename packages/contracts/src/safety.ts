import { z } from "zod";
import { publicCard } from "./profiles.js";
export const category = z.enum(["harassment", "spam", "impersonation", "other"]);
const note = (max: number) =>
  z
    .string()
    .trim()
    .refine((v) => Array.from(v).length <= max && !v.includes("\0") && !/[\uD800-\uDFFF]/u.test(v));
export const reportInput = z.strictObject({
  clientReportId: z.uuid(),
  targetId: z.uuid(),
  messageId: z.uuid().optional(),
  category,
  details: note(1000).optional(),
});
export const resolveInput = z.strictObject({
  decision: z.enum(["dismiss", "suspend"]),
  reason: note(500).refine(Boolean),
});
export const receipt = z.strictObject({ id: z.uuid(), createdAt: z.iso.datetime() });
export const caseSummary = receipt.extend({ category, status: z.enum(["open", "closed"]) });
export const caseDetail = caseSummary.extend({
  reporterId: z.uuid(),
  targetId: z.uuid(),
  messageId: z.uuid().nullable(),
  details: z.string(),
  evidence: z.union([publicCard, z.strictObject({ text: z.string() })]),
  review: resolveInput.extend({ moderatorId: z.uuid(), decidedAt: z.iso.datetime() }).nullable(),
});
export const casePage = z.strictObject({ items: z.array(caseSummary), nextCursor: z.string().nullable() });
export const blockPage = z.strictObject({
  items: z.array(z.strictObject({ peerId: z.uuid(), createdAt: z.iso.datetime() })),
  nextCursor: z.string().nullable(),
});
export const emptyResponse = z.null();
