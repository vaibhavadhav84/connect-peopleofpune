import { Inject, Injectable } from "@nestjs/common";
import { createHash } from "node:crypto";
import { caseDetail, reportInput, resolveInput } from "@people-of-pune/contracts";
import type { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";
import { Database } from "../../platform/database.js";
import { forbidden, memberError } from "../../platform/errors.js";
import { viewer, lockMembers, currentPair } from "../social/social.service.js";
import { LiveRoom } from "../world/room.js";
type Tx = Prisma.TransactionClient;
const absent = () => memberError(404, "NOT_AVAILABLE", "This resource is unavailable.");
async function staff(tx: Tx, actor: string, assured: boolean) {
  if (!assured) throw forbidden();
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT m.id FROM pune.member m JOIN pune.profile p ON m.id=p.member_id WHERE m.id=${actor}::uuid AND m.role='moderator' AND m.status='active'`;
  if (!rows.length) throw forbidden();
}
async function readCase(tx: Tx, id: string) {
  const [row] = await tx.$queryRaw<
    Record<string, unknown>[]
  >`SELECT r.id,r.reporter AS "reporterId",r.target AS "targetId",r.message_id AS "messageId",r.category,r.details,r.evidence,r.status,r.created_at AS "createdAt",
    CASE WHEN a.report_id IS NULL THEN NULL ELSE jsonb_build_object('moderatorId',a.moderator,'decision',a.decision,'reason',a.reason,'decidedAt',to_char(a.decided_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) END AS review
    FROM pune.report r LEFT JOIN pune.case_review a ON a.report_id=r.id WHERE r.id=${id}::uuid`;
  if (!row) throw absent();
  return caseDetail.parse({ ...row, createdAt: (row.createdAt as Date).toISOString() });
}

@Injectable()
export class SafetyService {
  constructor(
    @Inject(Database) private db: Database,
    @Inject(LiveRoom) private room: LiveRoom,
  ) {}
  private blockQueue: Promise<unknown> = Promise.resolve();
  block(actor: string, peer: string, set: boolean) {
    if (actor === peer) throw memberError(400, "INVALID_INPUT", "Choose another member.");
    const operation = this.blockQueue.then(async () => {
      const hidden = await this.db.required.$transaction(async (tx) => {
        const [lo, hi] = [actor, peer].sort();
        await lockMembers(tx, actor, peer);
        await viewer(tx, actor);
        if (!(await tx.profile.findUnique({ where: { memberId: peer }, select: { memberId: true } })))
          throw absent();
        await tx.$executeRaw`INSERT INTO pune.pair(lo,hi) VALUES(${lo}::uuid,${hi}::uuid) ON CONFLICT DO NOTHING`;
        const pair = await currentPair(tx, actor, peer, true);
        if (set) {
          const changed =
            await tx.$executeRaw`INSERT INTO pune.member_block(blocker_id,blocked_id) VALUES(${actor}::uuid,${peer}::uuid) ON CONFLICT DO NOTHING`;
          if (changed) {
            if (pair.conversationId)
              await tx.$executeRaw`UPDATE pune.thread SET closed_at=now() WHERE id=${pair.conversationId}::uuid`;
            await tx.$executeRaw`UPDATE pune.pair SET state='none',requester=NULL,thread=NULL,version=version+1 WHERE lo=${lo}::uuid AND hi=${hi}::uuid`;
          }
        } else await tx.memberBlock.deleteMany({ where: { blockerId: actor, blockedId: peer } });
        return !!(await tx.memberBlock.findFirst({
          where: {
            OR: [
              { blockerId: actor, blockedId: peer },
              { blockerId: peer, blockedId: actor },
            ],
          },
        }));
      });
      this.room.visibility(actor, peer, hidden);
      this.room.changed([actor, peer], "social.changed");
      this.room.changed([actor, peer], "inbox.changed");
    });
    this.blockQueue = operation.catch(() => {});
    return operation;
  }
  report(actor: string, input: z.infer<typeof reportInput>) {
    if (actor === input.targetId.toLowerCase())
      throw memberError(400, "INVALID_INPUT", "Choose another member.");
    const { category, details = "" } = input;
    const target = input.targetId.toLowerCase(),
      messageId = input.messageId?.toLowerCase(),
      key = input.clientReportId.toLowerCase();
    const fingerprint = createHash("sha256")
      .update(JSON.stringify([target, messageId ?? null, category, details]))
      .digest("hex");
    return this.db.required.$transaction(async (tx) => {
      await lockMembers(tx, actor, target);
      await viewer(tx, actor);
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtextextended(${actor + key},0))`;
      const [prior] = await tx.$queryRaw<
        { id: string; createdAt: Date; fingerprint: string }[]
      >`SELECT id,created_at AS "createdAt",fingerprint FROM pune.report WHERE reporter=${actor}::uuid AND client_id=${key}::uuid`;
      if (prior) {
        if (prior.fingerprint !== fingerprint)
          throw memberError(409, "KEY_REUSED", "This report key was already used.");
        return { created: false, id: prior.id, createdAt: prior.createdAt.toISOString() };
      }
      const profile = await tx.profile.findUnique({
        where: { memberId: target },
        select: { displayName: true, headline: true, avatarId: true },
      });
      if (!profile) throw absent();
      let evidence: unknown = { id: target, ...profile };
      if (messageId) {
        const [msg] = await tx.$queryRaw<
          { text: string }[]
        >`SELECT m.body AS text FROM pune.message m JOIN pune.thread t ON t.id=m.thread WHERE m.id=${messageId}::uuid AND m.sender=${target}::uuid AND ${actor}::uuid IN(t.lo,t.hi)`;
        if (!msg) throw absent();
        evidence = msg;
      }
      const [row] = await tx.$queryRaw<
        { id: string; createdAt: Date }[]
      >`INSERT INTO pune.report(reporter,target,message_id,client_id,fingerprint,category,details,evidence) VALUES(${actor}::uuid,${target}::uuid,${messageId ?? null}::uuid,${key}::uuid,${fingerprint},${category},${details},${JSON.stringify(evidence)}::jsonb) RETURNING id,created_at AS "createdAt"`;
      return { created: true, id: row!.id, createdAt: row!.createdAt.toISOString() };
    });
  }
  detail(actor: string, mfa: boolean, id: string) {
    return this.db.required.$transaction(
      async (tx) => {
        await staff(tx, actor, mfa);
        return readCase(tx, id);
      },
      { isolationLevel: "RepeatableRead" },
    );
  }
  async resolve(actor: string, mfa: boolean, id: string, input: z.infer<typeof resolveInput>) {
    const result = await this.db.required.$transaction(async (tx) => {
      await staff(tx, actor, mfa);
      const initial = await readCase(tx, id);
      if ([initial.reporterId, initial.targetId].includes(actor)) throw forbidden();
      await tx.$queryRaw`SELECT id FROM pune.member WHERE id IN (${actor}::uuid,${initial.targetId}::uuid) ORDER BY id FOR UPDATE`;
      await staff(tx, actor, mfa);
      const changed =
        await tx.$executeRaw`UPDATE pune.report SET status='closed' WHERE id=${id}::uuid AND status='open'`;
      if (!changed) throw memberError(409, "CASE_CLOSED", "Another reviewer closed this case.");
      await tx.$executeRaw`INSERT INTO pune.case_review(report_id,moderator,decision,reason) VALUES(${id}::uuid,${actor}::uuid,${input.decision},${input.reason})`;
      if (input.decision === "suspend")
        await tx.$executeRaw`UPDATE pune.member SET status='suspended' WHERE id=${initial.targetId}::uuid`;
      return readCase(tx, id);
    });
    if (input.decision === "suspend") this.room.revoke(result.targetId);
    return result;
  }
  list(
    actor: string,
    mfa: boolean,
    kind: "blocks" | "open" | "closed",
    limit: number,
    at: string | null,
    id: string | null,
  ) {
    return this.db.required.$transaction(
      async (tx) => {
        if (kind === "blocks") await viewer(tx, actor);
        else await staff(tx, actor, mfa);
        const rows = await tx.$queryRaw<
          { id: string; created_at: Date; category?: string; status?: string }[]
        >(
          kind === "blocks"
            ? Prisma.sql`
       SELECT blocked_id AS id,created_at FROM pune.member_block WHERE blocker_id=${actor}::uuid AND (${id}::uuid IS NULL OR (created_at,blocked_id)<(${at}::timestamptz,${id}::uuid)) ORDER BY created_at DESC,blocked_id DESC LIMIT ${limit + 1}`
            : Prisma.sql`
       SELECT id,category,status,created_at FROM pune.report WHERE status=${kind} AND (${id}::uuid IS NULL OR (created_at,id)>(${at}::timestamptz,${id}::uuid)) ORDER BY created_at,id LIMIT ${limit + 1}`,
        );
        const page = rows.slice(0, limit),
          last = page.at(-1);
        const items = page.map((r) =>
          kind === "blocks"
            ? { peerId: r.id, createdAt: r.created_at.toISOString() }
            : { id: r.id, category: r.category, status: r.status, createdAt: r.created_at.toISOString() },
        );
        return {
          items,
          nextCursor:
            rows.length > limit && last
              ? Buffer.from(JSON.stringify([actor, kind, last.created_at, last.id])).toString("base64url")
              : null,
        };
      },
      { isolationLevel: "RepeatableRead" },
    );
  }
}
