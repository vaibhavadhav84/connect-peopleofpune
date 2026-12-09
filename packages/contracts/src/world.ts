import { z } from "zod";
import { avatarId } from "./profiles.js";

export const joinWorld = z.strictObject({
  worldId: z.literal("hinjewadi"),
  sceneRevision: z.string().max(128),
});
const axis = z.number().min(-1).max(1);
const yaw = z.number().min(-Math.PI).max(Math.PI);
export const movement = z
  .strictObject({
    sessionId: z.uuid(),
    seq: z.int().positive(),
    moveX: axis,
    moveZ: axis,
    yaw,
  })
  .refine((v) => Math.hypot(v.moveX, v.moveZ) <= 1.001);
export const leaveWorld = z.strictObject({ sessionId: z.uuid() });
export const snapshot = z.strictObject({
  sessionId: z.uuid(),
  tick: z.int().nonnegative(),
  lastProcessedSeq: z.int().nonnegative(),
  players: z
    .array(
      z.strictObject({
        id: z.uuid(),
        avatarId,
        position: z.tuple([z.number(), z.number(), z.number()]),
        yaw,
      }),
    )
    .max(24),
});
export type Snapshot = z.infer<typeof snapshot>;
