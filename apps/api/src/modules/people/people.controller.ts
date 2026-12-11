import { currentPair } from "../social/social.service.js";
import { Controller, Get, Inject, Param, Query, UseGuards } from "@nestjs/common";
import { directoryPage, directoryQuery, peerDetail } from "@people-of-pune/contracts";
import { z } from "zod";
import { Database } from "../../platform/database.js";
import { forbidden, memberError } from "../../platform/errors.js";
import { MemberId, VerifiedMember } from "../identity/identity.js";

const boundary = z.tuple([z.literal("people-v1"), z.uuid(), z.string(), z.string(), z.uuid()]);
const invalid = () => memberError(400, "INVALID_INPUT", "Check the search or start again from the first page.");

function readCursor(cursor: string, actor: string, query: string) {
  try {
    const value = Buffer.from(cursor, "base64url");
    if (value.toString("base64url") !== cursor) throw invalid();
    const [, owner, filter, name, id] = boundary.parse(JSON.parse(value.toString("utf8")));
    if (owner !== actor || filter !== query || name.includes("\0")) throw invalid();
    return { name, id };
  } catch { throw invalid(); }
}

@Controller("api/v1/people")
@UseGuards(VerifiedMember)
export class PeopleController {
  constructor(@Inject(Database) private readonly db: Database) {}

  @Get(":peerId")
  detail(@MemberId() actor: string, @Param("peerId") peerId: string) {
    if (!z.uuid().safeParse(peerId).success) throw memberError(400, "INVALID_INPUT", "Invalid member ID.");
    return this.db.required.$transaction(async (tx) => {
      const viewer = await tx.profile.findFirst({ where: { memberId: actor, member: { status: "active" } }, select: { memberId: true } });
      if (!viewer) throw forbidden();
      const row = await tx.profile.findFirst({
        where: {
          memberId: { equals: peerId, not: actor },
          member: { status: "active", blocksMade: { none: { blockedId: actor } }, blocksReceived: { none: { blockerId: actor } } },
        },
        select: { memberId: true, displayName: true, avatarId: true, headline: true },
      });
      if (!row) throw memberError(404, "NOT_AVAILABLE", "This profile is unavailable.");
      const { memberId, ...fields } = row;
      return peerDetail.parse({ profile: { id: memberId, ...fields },
        relationship: await currentPair(tx,actor,memberId) });
    }, { isolationLevel: "RepeatableRead" });
  }

  @Get()
  list(@MemberId() actor: string, @Query() raw: unknown) {
    const parsed = directoryQuery.safeParse(raw);
    if (!parsed.success) throw invalid();
    const { q, limit, cursor } = parsed.data;
    const after = cursor ? readCursor(cursor, actor, q) : undefined;
    return this.db.required.$transaction(async (tx) => {
      const member = await tx.profile.findFirst({ where: { memberId: actor, member: { status: "active" } }, select: { memberId: true } });
      if (!member) throw forbidden();
      const rows = await tx.$queryRaw<{ id: string; displayName: string; headline: string; avatarId: string; folded: string }[]>
        `SELECT p.member_id AS id, p.display_name AS "displayName", p.headline, p.avatar_id AS "avatarId", lower(p.display_name) AS folded
         FROM pune.profile p JOIN pune.member m ON m.id = p.member_id
         WHERE p.listed AND m.status = 'active' AND m.id <> ${actor}::uuid
           AND (starts_with(lower(p.display_name), lower(${q})) OR starts_with(lower(p.headline), lower(${q})))
           AND NOT EXISTS (SELECT 1 FROM pune.member_block b WHERE (b.blocker_id, b.blocked_id) IN ((${actor}::uuid, m.id), (m.id, ${actor}::uuid)))
           AND (${after?.id ?? null}::uuid IS NULL OR (lower(p.display_name), m.id) > (${after?.name ?? ""}, ${after?.id ?? null}::uuid))
         ORDER BY lower(p.display_name), m.id LIMIT ${limit + 1}`;
      const page = rows.slice(0, limit);
      const last = page.at(-1);
      return directoryPage.parse({
        items: page.map(({ folded, ...card }) => card),
        nextCursor: rows.length > limit && last ? Buffer.from(JSON.stringify(["people-v1", actor, q, last.folded, last.id])).toString("base64url") : null,
      });
    }, { isolationLevel: "RepeatableRead" });
  }
}
