import { z } from "zod";
export const relationship = z.strictObject({
  peerId: z.uuid(),
  state: z.enum(["none", "pending", "connected"]),
  version: z.number().int().nonnegative(),
  requesterId: z.uuid().nullable(),
  conversationId: z.uuid().nullable(),
});
export const actionInput = z.strictObject({
  action: z.enum(["request", "accept", "cancel", "decline", "disconnect"]),
  expectedVersion: z.number().int().nonnegative(),
});
export const sendInput = z.strictObject({
  clientMessageId: z.uuid(),
  text: z
    .string()
    .trim()
    .min(1)
    .refine((s) => Array.from(s).length <= 2000 && !s.includes("\0") && !/[\uD800-\uDFFF]/u.test(s)),
});
export const seq = z
  .string()
  .regex(/^(0|[1-9]\d{0,18})$/)
  .refine((s) => BigInt(s) <= 9223372036854775807n);
export const message = sendInput.extend({
  id: z.uuid(),
  conversationId: z.uuid(),
  senderId: z.uuid(),
  seq,
  createdAt: z.iso.datetime(),
});
export const conversation = z.strictObject({
  id: z.uuid(),
  peerId: z.uuid(),
  lastSeq: seq,
  openedAt: z.iso.datetime(),
});
export const relationshipPage = z.strictObject({
  items: z.array(relationship),
  nextCursor: z.string().nullable(),
});
export const conversationPage = z.strictObject({
  items: z.array(conversation),
  nextCursor: z.string().nullable(),
});
export const historyPage = z.strictObject({ items: z.array(message), hasMore: z.boolean() });
