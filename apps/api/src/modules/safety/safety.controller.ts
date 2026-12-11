import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { ServerResponse } from "node:http";
import { reportInput, resolveInput } from "@people-of-pune/contracts";
import { z } from "zod";
import { VerifiedMember, MemberId, StaffAssurance } from "../identity/identity.js";
import { SafetyService } from "./safety.service.js";
import { memberError } from "../../platform/errors.js";
const invalid = () => memberError(400, "INVALID_INPUT", "Check the safety request fields.");
function parse<T>(schema: z.ZodType<T>, v: unknown) {
  const r = schema.safeParse(v);
  if (!r.success) throw invalid();
  return r.data;
}
const uuid = (v: string) => parse(z.uuid(), v).toLowerCase();
const page = z.strictObject({
  limit: z
    .string()
    .regex(/^(?:[1-9]|[1-4][0-9]|50)$/)
    .default("20")
    .transform(Number),
  cursor: z.string().min(1).max(1024).optional(),
});
const queue = page.extend({ status: z.enum(["open", "closed"]).default("open") });
@Controller("api/v1")
@UseGuards(VerifiedMember)
export class SafetyController {
  constructor(@Inject(SafetyService) private service: SafetyService) {}
  private quotas = new Map<string, { window: number; n: number }>();
  private nextSweep = 0;
  private quota(actor: string, reports: boolean, res: ServerResponse) {
    const length = reports ? 3600000 : 60000,
      now = Date.now(),
      window = Math.floor(now / length),
      key = actor + (reports ? "report" : "block");
    if (this.quotas.size && now >= this.nextSweep) {
      this.nextSweep = now + 60000;
      for (const [k, v] of this.quotas)
        if (v.window !== Math.floor(now / (k.endsWith("report") ? 3600000 : 60000))) this.quotas.delete(k);
    }
    const old = this.quotas.get(key),
      n = old?.window === window ? old.n + 1 : 1;
    if (n > (reports ? 5 : 30)) {
      res.setHeader("Retry-After", Math.ceil(((window + 1) * length - now) / 1000));
      throw memberError(429, "RATE_LIMITED", "Please try again later.");
    }
    this.quotas.set(key, { window, n });
  }
  @Put("me/blocks/:peer") @HttpCode(204) set(
    @MemberId() actor: string,
    @Param("peer") peer: string,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    this.quota(actor, false, res);
    return this.service.block(actor, uuid(peer), true);
  }
  @Delete("me/blocks/:peer") @HttpCode(204) remove(
    @MemberId() actor: string,
    @Param("peer") peer: string,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    this.quota(actor, false, res);
    return this.service.block(actor, uuid(peer), false);
  }
  @Post("reports") async report(
    @MemberId() actor: string,
    @Body() raw: unknown,
    @Res({ passthrough: true }) res: ServerResponse,
  ) {
    this.quota(actor, true, res);
    const { created, ...receipt } = await this.service.report(actor, parse(reportInput, raw));
    res.statusCode = created ? 201 : 200;
    return receipt;
  }
  @Get("me/blocks") blocks(@MemberId() actor: string, @Query() raw: unknown) {
    return this.list(actor, false, "blocks", parse(page, raw));
  }
  @Get("moderation/reports") cases(
    @MemberId() actor: string,
    @StaffAssurance() mfa: boolean,
    @Query() raw: unknown,
  ) {
    const q = parse(queue, raw);
    return this.list(actor, mfa, q.status, q);
  }
  private list(actor: string, mfa: boolean, kind: "open" | "closed" | "blocks", q: z.infer<typeof page>) {
    let at = null,
      id = null;
    if (q.cursor) {
      try {
        const bytes = Buffer.from(q.cursor, "base64url");
        if (bytes.toString("base64url") !== q.cursor) throw invalid();
        const [owner, scope, date, key] = z
          .tuple([z.uuid(), z.string(), z.iso.datetime(), z.uuid()])
          .parse(JSON.parse(bytes.toString()));
        if (owner !== actor || scope !== kind) throw invalid();
        at = date;
        id = key;
      } catch {
        throw invalid();
      }
    }
    return this.service.list(actor, mfa, kind, q.limit, at, id);
  }
  @Get("moderation/reports/:id") detail(
    @MemberId() actor: string,
    @StaffAssurance() mfa: boolean,
    @Param("id") id: string,
  ) {
    return this.service.detail(actor, mfa, uuid(id));
  }
  @Post("moderation/reports/:id/resolution") @HttpCode(200) resolve(
    @MemberId() actor: string,
    @StaffAssurance() mfa: boolean,
    @Param("id") id: string,
    @Body() raw: unknown,
  ) {
    return this.service.resolve(actor, mfa, uuid(id), parse(resolveInput, raw));
  }
}
