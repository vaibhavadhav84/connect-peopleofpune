import { Body, Controller, Get, Inject, Param, Post, Query, Res, UseGuards } from "@nestjs/common";
import { actionInput, relationshipPage, conversationPage, sendInput, seq } from "@people-of-pune/contracts";
import type { ServerResponse } from "node:http";
import { z } from "zod";
import { memberError } from "../../platform/errors.js";
import { MemberId, VerifiedMember } from "../identity/identity.js";
import { LiveRoom } from "../world/room.js";
import { SocialService } from "./social.service.js";

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw memberError(400, "INVALID_INPUT", "Check the request fields.");
  return parsed.data;
}
const limit = z
  .string()
  .regex(/^(?:[1-9]|[1-4][0-9]|50)$/)
  .default("20")
  .transform(Number);
const page = z.strictObject({ limit, cursor: z.string().min(1).max(1024).optional() });
const relations = page.extend({ state: z.enum(["pending", "connected"]).optional() });
const history = z
  .strictObject({ limit, afterSeq: seq.optional(), beforeSeq: seq.optional() })
  .refine((v) => !(v.afterSeq && v.beforeSeq));
const boundary = z.tuple([z.string(), z.uuid(), z.string(), z.uuid(), z.iso.datetime().nullable()]);
const id = (value: string) => parse(z.uuid(), value).toLowerCase();

@Controller("api/v1")
@UseGuards(VerifiedMember)
export class SocialController {
  constructor(
    @Inject(SocialService) private service: SocialService,
    @Inject(LiveRoom) private room: LiveRoom,
  ) {}
  private bucket = -1;
  private counts = new Map<string, number>();
  private quota(actor: string, kind: string, max: number, res: ServerResponse) {
    const now = Date.now(),
      minute = Math.floor(now / 60000);
    if (minute !== this.bucket) {
      this.bucket = minute;
      this.counts.clear();
    }
    const key = actor + kind,
      count = this.counts.get(key) ?? 0;
    if (count >= max) {
      res.setHeader("Retry-After", 60 - (Math.floor(now / 1000) % 60));
      throw memberError(429, "RATE_LIMITED", "Please try again in a minute.");
    }
    this.counts.set(key, count + 1);
  }
  private async collection(actor: string, threads: boolean, raw: unknown) {
    const query = parse(threads ? page : relations, raw);
    const state = "state" in query ? String(query.state) : undefined;
    const kind = threads ? "conversations" : "relationships";
    let after = null,
      date = null;
    if (query.cursor) {
      try {
        const bytes = Buffer.from(query.cursor, "base64url");
        if (bytes.toString("base64url") !== query.cursor) throw Error();
        const [k, a, s, last, at] = boundary.parse(JSON.parse(bytes.toString()));
        if (k !== kind || a !== actor || s !== (state ?? "") || threads !== Boolean(at)) throw Error();
        after = last;
        date = at;
      } catch {
        throw memberError(400, "INVALID_INPUT", "Restart from the first page.");
      }
    }
    const rows = await this.service.list(actor, threads, query.limit, state, after, date);
    const items = rows.slice(0, query.limit),
      last = items.at(-1);
    const nextCursor =
      rows.length > items.length && last
        ? Buffer.from(
            JSON.stringify([
              kind,
              actor,
              state ?? "",
              threads ? last.conversationId : last.peerId,
              threads ? last.openedAt : null,
            ]),
          ).toString("base64url")
        : null;
    if (threads)
      return conversationPage.parse({
        items: items.map((r) => ({
          id: r.conversationId,
          peerId: r.peerId,
          openedAt: r.openedAt?.toISOString(),
          lastSeq: r.lastSeq,
        })),
        nextCursor,
      });
    return relationshipPage.parse({ items: items.map(({ openedAt, lastSeq, ...r }) => r), nextCursor });
  }
  @Get("relationships") relationships(@MemberId() actor: string, @Query() q: unknown) {
    return this.collection(actor, false, q);
  }
  @Get("conversations") conversations(@MemberId() actor: string, @Query() q: unknown) {
    return this.collection(actor, true, q);
  }
  @Post("relationships/:peer/actions")
  async act(
    @MemberId() actor: string,
    @Param("peer") peer: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    this.quota(actor, "actions", 10, res);
    const result = await this.service.act(actor, id(peer), parse(actionInput, body));
    this.room.changed([actor, result.peerId], "social.changed");
    this.room.changed([actor, result.peerId], "inbox.changed");
    res.statusCode = 200;
    return result;
  }
  @Get("conversations/:thread/messages")
  messages(@MemberId() actor: string, @Param("thread") thread: string, @Query() raw: unknown) {
    const q = parse(history, raw);
    return this.service.history(actor, id(thread), q.limit, q.afterSeq, q.beforeSeq);
  }
  @Post("conversations/:thread/messages")
  async send(
    @MemberId() actor: string,
    @Param("thread") thread: string,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    this.quota(actor, "messages", 30, res);
    const result = await this.service.send(actor, id(thread), parse(sendInput, body));
    res.statusCode = result.created ? 201 : 200;
    if (result.created) this.room.changed([actor, result.peer], "inbox.changed");
    return result.message;
  }
}
