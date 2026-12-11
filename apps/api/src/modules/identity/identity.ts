import { Injectable, type CanActivate, type ExecutionContext, createParamDecorator } from "@nestjs/common";
import { createRemoteJWKSet, errors, jwtVerify } from "jose";
import { z } from "zod";
import type { ServerResponse } from "node:http";
import { memberError, unauthenticated } from "../../platform/errors.js";

interface MemberRequest {
  method: string;
  headers: { authorization?: string };
  staffAssurance?: boolean;
  memberId?: string;
}
export const StaffAssurance = createParamDecorator((_data:unknown,ctx:ExecutionContext)=>ctx.switchToHttp().getRequest<MemberRequest>().staffAssurance===true);
export const MemberId = createParamDecorator((_data: unknown, ctx: ExecutionContext) =>
  ctx.switchToHttp().getRequest<MemberRequest>().memberId);

const claims = z.object({ sub: z.uuid(), role: z.literal("authenticated"), is_anonymous: z.literal(false).optional() });
const confirmedUser = z.object({
  id: z.uuid(), email: z.string().min(1), email_confirmed_at: z.iso.datetime({ offset: true }),
  is_anonymous: z.literal(false).optional(),
});

@Injectable()
export class VerifiedMember implements CanActivate {
  private readonly reads = new Map<string, number>();
  private minute = -1;
  private readonly issuer?: string;
  private readonly keys?: ReturnType<typeof createRemoteJWKSet>;
  private readonly publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;

  constructor() {
    const url = process.env.SUPABASE_URL;
    if (!url && !this.publishableKey) return;
    if (!url || !this.publishableKey?.startsWith("sb_publishable_")) throw new Error("Incomplete Supabase configuration");
    const origin = new URL(url);
    if ((origin.protocol !== "https:" && !(origin.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname))) ||
        origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
      throw new Error("Invalid Supabase project origin");
    }
    this.issuer = origin.origin + "/auth/v1";
    this.keys = createRemoteJWKSet(new URL(this.issuer + "/.well-known/jwks.json"), {
      timeoutDuration: 3000, cooldownDuration: 5000, cacheMaxAge: 300000,
    });
  }

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<MemberRequest>();
    const token = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? "")?.[1];
    if (!token) throw unauthenticated();
    const readResponse = request.method === "GET" ? context.switchToHttp().getResponse<ServerResponse>() : undefined;
    const { id, staffAssurance } = await this.verify(token, readResponse);
    request.memberId = id;
    request.staffAssurance=staffAssurance;
    return true;
  }

  async verify(token: string, readResponse?: ServerResponse) {
    if (!this.keys || !this.issuer || !this.publishableKey) {
      throw memberError(503, "UNAVAILABLE", "Member sign-in is unavailable.");
    }

    let id: string;
    let staffAssurance=false;
    let expires: number;
    try {
      const { payload } = await jwtVerify(token, this.keys, {
        algorithms: ["ES256", "RS256"], issuer: this.issuer, audience: "authenticated",
        requiredClaims: ["exp", "sub", "iat"],
      });
      expires = z.number().int().parse(payload.exp) * 1000;
      staffAssurance=payload.aal==="aal2";
      id = claims.parse(payload).sub;
    } catch (error) {
      if (error instanceof errors.JWKSTimeout || error instanceof TypeError ||
          (error instanceof errors.JOSEError && error.code === "ERR_JOSE_GENERIC")) {
        throw memberError(503, "UNAVAILABLE", "Identity verification is temporarily unavailable.");
      }
      throw unauthenticated();
    }

    if (readResponse) {
      const now = Date.now();
      const minute = Math.floor(now / 60000);
      if (minute !== this.minute) {
        this.minute = minute;
        this.reads.clear();
      }
      const count = this.reads.get(id) ?? 0;
      if (count >= 120) {
        readResponse
          .setHeader("Retry-After", Math.ceil(((minute + 1) * 60000 - now) / 1000));
        throw memberError(429, "RATE_LIMITED", "Please wait before loading your account again.");
      }
      this.reads.set(id, count + 1);
    }

    // A correctly signed Supabase access token can also belong to a phone-only user.
    const user = await fetch(this.issuer + "/user", {
      headers: { Authorization: "Bearer " + token, apikey: this.publishableKey },
      redirect: "error", signal: AbortSignal.timeout(3000),
    }).catch(() => null);
    if (!user || user.status >= 500 || user.status === 429) {
      throw memberError(503, "UNAVAILABLE", "Identity verification is temporarily unavailable.");
    }
    if (!user.ok) throw unauthenticated();
    const result = confirmedUser.safeParse(await user.json().catch(() => null));
    if (!result.success || result.data.id !== id) throw unauthenticated();
    return { id, expires, staffAssurance };
  }
}
