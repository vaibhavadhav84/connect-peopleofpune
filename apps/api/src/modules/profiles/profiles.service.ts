import { Inject, Injectable } from "@nestjs/common";
import { avatarCatalogue, avatarIds, me, myProfile, type OnboardingInput, type ProfilePatch } from "@people-of-pune/contracts";
import type { Prisma, Profile as ProfileRow } from "../../generated/prisma/client.js";
import { Database } from "../../platform/database.js";
import { forbidden, memberError } from "../../platform/errors.js";

const catalogue = avatarCatalogue.parse({
  revision: "1",
  items: avatarIds.map((id) => ({
    id, label: id.charAt(0).toUpperCase() + id.slice(1), previewUrl: "/avatars/" + id + ".png",
  })),
});

function toProfile(row: ProfileRow) {
  return myProfile.parse({ ...row, id: row.memberId });
}

async function lockActiveMember(tx: Prisma.TransactionClient, id: string) {
  const [member] = await tx.$queryRaw<{ status: string }[]>
    `SELECT status FROM pune.member WHERE id = ${id}::uuid FOR UPDATE`;
  if (member?.status !== "active") throw forbidden();
}

@Injectable()
export class ProfilesService {
  constructor(@Inject(Database) private readonly db: Database) {}

  async getMe(id: string) {
    const member = await this.db.required.member.findUnique({ where: { id }, include: { profile: true } });
    if (member && member.status !== "active") throw forbidden();
    return me.parse(member?.profile
      ? { onboarding: "complete", profile: toProfile(member.profile) }
      : { onboarding: "pending", profile: null });
  }

  async avatars(id: string) {
    const member = await this.db.required.member.findUnique({ where: { id }, select: { status: true } });
    if (member && member.status !== "active") throw forbidden();
    return catalogue;
  }

  async onboard(id: string, input: OnboardingInput) {
    return this.db.required.$transaction(async (tx) => {
      // The conflict wait and row lock serialize all onboarding/edit attempts for this subject.
      await tx.$executeRaw`INSERT INTO pune.member (id) VALUES (${id}::uuid) ON CONFLICT (id) DO NOTHING`;
      await lockActiveMember(tx, id);
      const previous = await tx.profile.findUnique({ where: { memberId: id } });
      if (previous) return { created: false, profile: toProfile(previous) };
      const row = await tx.profile.create({ data: { ...input, memberId: id } });
      return { created: true, profile: toProfile(row) };
    });
  }

  async update(id: string, input: ProfilePatch) {
    const { expectedRevision, ...fields } = input;
    return this.db.required.$transaction(async (tx) => {
      await lockActiveMember(tx, id);
      const profile = await tx.profile.findUnique({ where: { memberId: id } });
      if (!profile) throw forbidden();
      if (profile.revision !== expectedRevision) {
        throw memberError(409, "STALE_VERSION", "Your profile changed. Reload it before saving.");
      }
      const row = await tx.profile.update({
        where: { memberId: id }, data: { ...fields, revision: { increment: 1 } },
      });
      return toProfile(row);
    });
  }
}
