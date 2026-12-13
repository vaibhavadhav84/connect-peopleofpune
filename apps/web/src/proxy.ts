import { realtimeOrigin } from "./features/world/public-origin";
import { type NextRequest, NextResponse } from "next/server";
import { publicIdentityConfig } from "./features/identity/public-config";

export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const authOrigin = publicIdentityConfig()?.url ?? "";
  const development = process.env.NODE_ENV === "development";
  const wasm = request.nextUrl.pathname === "/hinjewadi" ? " 'wasm-unsafe-eval'" : "";
  const liveOrigin = realtimeOrigin();
  const socketOrigin = liveOrigin ? new URL(liveOrigin).origin.replace(/^http/, "ws") : request.nextUrl.origin.replace(/^http/, "ws");
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${wasm}${development ? " 'unsafe-eval'" : ""}`,
    `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' data:", "font-src 'self'",
    `connect-src 'self' ${authOrigin} ${wasm ? socketOrigin : ""}${development ? " ws://localhost:* ws://127.0.0.1:*" : ""}`,
    "frame-ancestors 'none'", "base-uri 'none'", "form-action 'self'", "object-src 'none'",
  ].join("; ");
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Content-Type-Options", "nosniff");
  return response;
}

export const config = { matcher: ["/account", "/account/callback", "/hinjewadi"] };
