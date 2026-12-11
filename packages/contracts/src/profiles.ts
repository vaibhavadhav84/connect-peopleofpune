import { relationship } from "./social.js";
import { z } from "zod";

const text = (max: number) => z.string().refine(
  (value) => Array.from(value).length <= max && !value.includes("\0") && !/[\uD800-\uDFFF]/u.test(value),
  { message: `Use at most ${max} characters and omit null characters.` },
);

export const avatarIds = ["banyan", "marigold", "monsoon"] as const;
export const avatarId = z.enum(avatarIds);
export const avatarCatalogue = z.object({
  revision: z.string(),
  items: z.array(z.object({ id: avatarId, label: z.string(), previewUrl: z.string() })),
});

const displayName = z.string().trim().min(1).pipe(text(60));
const headline = text(120);
export const onboardingInput = z.strictObject({
  displayName, avatarId, headline: headline.optional(), listed: z.boolean().optional(),
});
export const profilePatch = onboardingInput.partial().extend({
  expectedRevision: z.number().int().min(1).max(2147483647),
}).refine((input) => Object.keys(input).length > 1, { message: "Change at least one profile field." });
export const myProfile = z.object({
  id: z.uuid(), displayName, headline, avatarId, listed: z.boolean(), revision: z.number().int().positive(),
});
export const me = z.discriminatedUnion("onboarding", [
  z.object({ onboarding: z.literal("pending"), profile: z.null() }),
  z.object({ onboarding: z.literal("complete"), profile: myProfile }),
]);
export const apiError = z.object({ error: z.object({
  code: z.string(), message: z.string(), requestId: z.uuid(),
}) });
export type Profile = z.infer<typeof myProfile>;
export type OnboardingInput = z.infer<typeof onboardingInput>;
export type ProfilePatch = z.infer<typeof profilePatch>;

export const publicCard = myProfile.pick({ id: true, displayName: true, headline: true, avatarId: true }).strict();
export const directoryQuery = z.strictObject({
  q: z.string().trim().pipe(text(60)).default(""),
  limit: z.string().regex(/^(?:[1-9]|[1-4][0-9]|50)$/).default("20").transform(Number),
  cursor: z.string().min(1).max(2048).optional(),
});
export const directoryPage = z.strictObject({ items: z.array(publicCard), nextCursor: z.string().nullable() });
export const peerDetail = z.strictObject({
  profile: publicCard,
  relationship,
});
