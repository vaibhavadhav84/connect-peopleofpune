import { Inject, Injectable } from "@nestjs/common";
import { actionInput, message, relationship, sendInput } from "@people-of-pune/contracts";
import type { z } from "zod";
import { Prisma } from "../../generated/prisma/client.js";
import { Database } from "../../platform/database.js";
import { forbidden, memberError } from "../../platform/errors.js";

type Tx = Prisma.TransactionClient;
type Pair = {
  state: "none" | "pending" | "connected";
  version: number;
  requesterId: string | null;
  conversationId: string | null;
};
const empty: Pair = { state: "none", version: 0, requesterId: null, conversationId: null };
const columns = Prisma.sql`state,version,requester AS "requesterId",thread AS "conversationId"`;
const absent = () => memberError(404, "NOT_AVAILABLE", "This member or conversation is unavailable.");
const conflict = (code: string) => memberError(409, code, "This operation conflicts with the current state.");
const messageColumns = Prisma.sql`id,thread AS "conversationId",sender AS "senderId",client_id AS "clientMessageId",body AS text,seq::text,created_at AS "createdAt"`;
type Stored = Omit<z.infer<typeof message>, "createdAt"> & { createdAt: Date };
const wire = (row: Stored) => message.parse({ ...row, createdAt: row.createdAt.toISOString() });
export async function currentPair(tx: Tx, actor: string, peer: string, lock = false) {
  const [lo, hi] = [actor, peer].sort();
  const [row] = await tx.$queryRaw<
    Pair[]
  >`SELECT ${columns} FROM pune.pair WHERE lo=${lo}::uuid AND hi=${hi}::uuid ${lock ? Prisma.sql`FOR UPDATE` : Prisma.empty}`;
  return relationship.parse({ peerId: peer, ...(row ?? empty) });
}
export async function viewer(tx: Tx, id: string) {
  if (
    !(await tx.profile.findFirst({
      where: { memberId: id, member: { status: "active" } },
      select: { memberId: true },
    }))
  )
    throw forbidden();
}
async function eligible(tx: Tx, actor: string, peer: string) {
  await viewer(tx, actor);
  if (
    !(await tx.profile.findFirst({
      where: {
        memberId: peer,
        member: {
          status: "active",
          blocksMade: { none: { blockedId: actor } },
          blocksReceived: { none: { blockerId: actor } },
        },
      },
      select: { memberId: true },
    }))
  )
    throw absent();
}
export async function lockMembers(tx: Tx, a: string, b: string) {
  await tx.$queryRaw`SELECT id FROM pune.member WHERE id IN (${a}::uuid,${b}::uuid) ORDER BY id FOR SHARE`;
}
async function threadAccess(tx: Tx, id: string, actor: string, lock: boolean) {
  await viewer(tx, actor);
  const [row] = await tx.$queryRaw<
    { lo: string; hi: string }[]
  >`SELECT lo,hi FROM pune.thread WHERE id=${id}::uuid AND ${actor}::uuid IN(lo,hi)`;
  if (!row) throw absent();
  const peer = row.lo === actor ? row.hi : row.lo;
  if (lock) await lockMembers(tx, actor, peer);
  const pair = await currentPair(tx, actor, peer, lock);
  if (pair.conversationId !== id) throw absent();
  await eligible(tx, actor, peer);
  return peer;
}

@Injectable()
export class SocialService {
  constructor(@Inject(Database) private db: Database) {}
  act(actor: string, peer: string, input: z.infer<typeof actionInput>) {
    if (peer === actor) throw memberError(400, "INVALID_INPUT", "Choose another member.");
    return this.db.required.$transaction(async (tx) => {
      const [lo, hi] = [actor, peer].sort();
      await lockMembers(tx, actor, peer);
      await eligible(tx, actor, peer);
      await tx.$executeRaw`INSERT INTO pune.pair(lo,hi) VALUES(${lo}::uuid,${hi}::uuid) ON CONFLICT DO NOTHING`;
      const p = await currentPair(tx, actor, peer, true);
      await eligible(tx, actor, peer);
      if (p.version !== input.expectedVersion) throw conflict("STALE_VERSION");
      const a = input.action;
      if (
        (a === "request" && p.state !== "none") ||
        (a === "disconnect" && p.state !== "connected") ||
        (["accept", "cancel", "decline"].includes(a) && p.state !== "pending")
      )
        throw conflict("INVALID_TRANSITION");
      if (p.state === "pending" && (a === "cancel") !== (p.requesterId === actor)) throw forbidden();
      const state = a === "request" ? "pending" : a === "accept" ? "connected" : "none";
      if (a === "disconnect")
        await tx.$executeRaw`UPDATE pune.thread SET closed_at=now() WHERE id=${p.conversationId}::uuid`;
      const [thread] =
        a === "accept"
          ? await tx.$queryRaw<
              { id: string }[]
            >`INSERT INTO pune.thread(lo,hi) VALUES(${lo}::uuid,${hi}::uuid) RETURNING id`
          : [];
      await tx.$executeRaw`UPDATE pune.pair SET state=${state}, version=version+1, requester=${a === "request" ? actor : null}::uuid,thread=${thread?.id ?? null}::uuid WHERE lo=${lo}::uuid AND hi=${hi}::uuid`;
      return currentPair(tx, actor, peer);
    });
  }
  send(actor: string, id: string, input: z.infer<typeof sendInput>) {
    return this.db.required.$transaction(async (tx) => {
      const peer = await threadAccess(tx, id, actor, true);
      const [prior] = await tx.$queryRaw<
        Stored[]
      >`SELECT ${messageColumns} FROM pune.message WHERE thread=${id}::uuid AND sender=${actor}::uuid AND client_id=${input.clientMessageId}::uuid`;
      if (prior) {
        if (prior.text !== input.text) throw conflict("KEY_REUSED");
        return { created: false, peer, message: wire(prior) };
      }
      const [row] = await tx.$queryRaw<
        Stored[]
      >`WITH bumped AS (UPDATE pune.thread SET last_seq=last_seq+1 WHERE id=${id}::uuid RETURNING last_seq)
        INSERT INTO pune.message(thread,sender,client_id,seq,body) SELECT ${id}::uuid,${actor}::uuid,${input.clientMessageId}::uuid,last_seq,${input.text} FROM bumped RETURNING ${messageColumns}`;
      return { created: true, peer, message: wire(row!) };
    });
  }
  history(actor: string, id: string, limit: number, after?: string, before?: string) {
    return this.db.required.$transaction(
      async (tx) => {
        await threadAccess(tx, id, actor, false);
        const rows = await tx.$queryRaw<
          Stored[]
        >`SELECT ${messageColumns} FROM pune.message WHERE thread=${id}::uuid
        ${after ? Prisma.sql`AND seq>${after}::bigint ORDER BY seq::bigint ASC` : Prisma.sql`${before ? Prisma.sql`AND seq<${before}::bigint` : Prisma.empty} ORDER BY seq::bigint DESC`} LIMIT ${limit + 1}`;
        const items = rows.slice(0, limit).map(wire);
        return { items: after ? items : items.reverse(), hasMore: rows.length > limit };
      },
      { isolationLevel: "RepeatableRead" },
    );
  }
  list(
    actor: string,
    threads: boolean,
    limit: number,
    state: string | undefined,
    after: string | null,
    date: string | null,
  ) {
    return this.db.required.$transaction(
      async (tx) => {
        await viewer(tx, actor);
        const rows = await tx.$queryRaw<
          (Pair & { peerId: string; openedAt: Date | null; lastSeq: string | null })[]
        >`
        SELECT p.state,p.version,p.requester AS "requesterId",p.thread AS "conversationId",m.id AS "peerId",t.opened_at AS "openedAt",t.last_seq::text AS "lastSeq"
        FROM pune.pair p JOIN pune.member m ON m.id=CASE WHEN p.lo=${actor}::uuid THEN p.hi ELSE p.lo END
        JOIN pune.profile f ON f.member_id=m.id LEFT JOIN pune.thread t ON t.id=p.thread
        WHERE ${actor}::uuid IN(p.lo,p.hi) AND m.status='active' AND p.state<>'none'
        AND NOT EXISTS(SELECT 1 FROM pune.member_block b WHERE (b.blocker_id,b.blocked_id) IN ((m.id,${actor}::uuid),(${actor}::uuid,m.id)))
        ${
          threads
            ? Prisma.sql`AND p.state='connected' AND (${after}::uuid IS NULL OR (t.opened_at,t.id)<(${date}::timestamptz,${after}::uuid)) ORDER BY t.opened_at DESC,t.id DESC`
            : Prisma.sql`AND (${state ?? null}::text IS NULL OR p.state=${state ?? null}) AND (${after}::uuid IS NULL OR m.id>${after}::uuid) ORDER BY m.id`
        } LIMIT ${limit + 1}`;
        return rows;
      },
      { isolationLevel: "RepeatableRead" },
    );
  }
}
