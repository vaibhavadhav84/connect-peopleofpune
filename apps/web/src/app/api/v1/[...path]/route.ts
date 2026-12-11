import type { NextRequest } from "next/server";

const endpoints = new Map([
  ["reports","POST"],["moderation/reports","GET"],["me/blocks","GET"],["relationships","GET"], ["conversations","GET"], ["people", "GET"], ["me", "GET"], ["avatars", "GET"], ["me/onboarding", "PUT"], ["me/profile", "PATCH"],
]);
const privateHeaders = { "Cache-Control": "no-store", "Content-Type": "application/json" };

function failure(status: number, code: string, message: string) {
  return Response.json({ error: { code, message, requestId: crypto.randomUUID() } }, {
    status, headers: privateHeaders,
  });
}

async function forward(request: NextRequest, ctx: RouteContext<"/api/v1/[...path]">) {
  const path = (await ctx.params).path.join("/");
  const method = /^people\/[a-f0-9-]{36}$/i.test(path) ? "GET" : endpoints.get(path);
  const action = /^relationships\/[a-f0-9-]{36}\/actions$/i.test(path) && request.method === "POST";
  const messages = /^conversations\/[a-f0-9-]{36}\/messages$/i.test(path) && ["GET","POST"].includes(request.method);
  const block=/^me\/blocks\/[a-f0-9-]{36}$/i.test(path) && ["PUT","DELETE"].includes(request.method);
  const staff=/^moderation\/reports\/[a-f0-9-]{36}$/i.test(path) && request.method==="GET" ||
    /^moderation\/reports\/[a-f0-9-]{36}\/resolution$/i.test(path) && request.method==="POST";
  if (!block && !staff && !action && !messages && method !== request.method) return failure(404, "NOT_AVAILABLE", "Unknown member operation.");
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return failure(403, "FORBIDDEN", "Use the member page to access this resource.");
  }
  const authorization = request.headers.get("authorization");
  if (!authorization?.match(/^Bearer [^\s]+$/i)) return failure(401, "UNAUTHENTICATED", "Please sign in.");
  let body: Uint8Array<ArrayBuffer> | undefined;
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (origin && origin !== request.nextUrl.origin && new URL(request.url).origin !== origin) {
      // Reverse proxies may change the request URL. Same-origin Fetch Metadata is
      // browser-controlled and proves this request originated at the serving site.
      if (request.headers.get("sec-fetch-site") !== "same-origin") {
        return failure(403, "FORBIDDEN", "Profile changes must come from this site.");
      }
    }
    if (!block){
    if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") {
      return failure(400, "INVALID_INPUT", "Expected a JSON profile.");
    }
    const reader = request.body?.getReader();
    if (!reader) return failure(400, "INVALID_INPUT", "A profile is required.");
    const bytes = new Uint8Array(16384);
    let offset = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (offset + value.length > bytes.length) {
        await reader.cancel();
        return failure(413, "TOO_LARGE", "Profile data exceeds 16 KiB.");
      }
      bytes.set(value, offset);
      offset += value.length;
    }
    body = bytes.subarray(0, offset);
    } else {
      const reader=request.body?.getReader();
      if(reader){
        for(;;){
          const chunk=await reader.read();
          if(chunk.done)break;
          if(chunk.value.length){await reader.cancel();return failure(400,"INVALID_INPUT","Expected an empty body.");}
        }
      }
    }
  }
  try {
    const origin = new URL(process.env.API_ORIGIN ?? "http://127.0.0.1:3001");
    if (!["https:", "http:"].includes(origin.protocol) || origin.username || origin.password) {
      throw new Error("Invalid API origin");
    }
    const target = new URL("/api/v1/" + path, origin.origin);
    if (request.method === "GET") target.search = request.nextUrl.search;
    const upstream = await fetch(target, {
      method: request.method, headers: { authorization, "Content-Type": "application/json" },
      body, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
    });
    const headers = new Headers(privateHeaders);
    const retryAfter = upstream.headers.get("retry-after");
    if (retryAfter) headers.set("Retry-After", retryAfter);
    return new Response(upstream.status===204?null:upstream.body, { status: upstream.status, headers });
  } catch {
    return failure(503, "UNAVAILABLE", "The member service is temporarily unavailable.");
  }
}

export { forward as GET, forward as PUT, forward as PATCH, forward as POST,forward as DELETE };
