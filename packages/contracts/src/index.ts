import { z } from "zod";

export const liveness = z.object({ status: z.literal("ok") });
export const ready = z.object({ status: z.literal("ready") });
export const unavailable = z.object({ status: z.literal("unavailable") });

export type Liveness = z.infer<typeof liveness>;
export type Readiness = z.infer<typeof ready> | z.infer<typeof unavailable>;

export * from "./profiles.js";
export * from "./world.js";
export * from "./social.js";
export * from "./safety.js";
