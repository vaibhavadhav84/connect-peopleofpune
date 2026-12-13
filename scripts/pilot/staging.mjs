import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const { io } = createRequire(new URL("../../apps/web/package.json", import.meta.url))("socket.io-client");
const scene = JSON.parse(readFileSync(new URL("../../packages/world-data/src/hinjewadi.json", import.meta.url)));

export async function checkIngress(webOrigin, realtimeOrigin = webOrigin) {
  const get = (path) => fetch(new URL(path, webOrigin), { redirect: "error", signal: AbortSignal.timeout(10000) });
  const page = await get("/hinjewadi");
  assert.equal(page.status, 200, "Hinjewadi entry must load");
  assert.match(await page.text(), /Hinjewadi/);
  const model = await get(scene.model);
  assert.equal(model.status, 200, "The release scene must be available");
  assert.equal(createHash("sha256").update(Buffer.from(await model.arrayBuffer())).digest("hex"), scene.sha256);
  const member = await get("/api/v1/me");
  assert.equal(member.status, 401, "Anonymous member access must be rejected");
  assert.match(member.headers.get("cache-control") ?? "", /no-store/i);
  assert.equal((await member.json()).error.code, "UNAUTHENTICATED");

  const socket = io(new URL("/v1", realtimeOrigin).href, {
    transports: ["websocket"], autoConnect: false, reconnection: false, auth: { protocolVersion: 1 },
  });
  try {
    const denied = once(socket, "connect_error", { signal: AbortSignal.timeout(10000) });
    socket.connect();
    const [error] = await denied;
    assert.equal(error.data?.code, "UNAUTHENTICATED", "Expected an application denial through the WebSocket ingress");
  } finally {
    socket.disconnect();
  }
  return { webOrigin, realtimeOrigin, sceneRevision: scene.revision, checks: ["Hinjewadi entry", "scene SHA-256", "private HTTP denial", "WebSocket upgrade and private namespace denial"] };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const raw = process.env.STAGING_ORIGIN;
  if (!raw) throw new Error("Set STAGING_ORIGIN to the deployed staging HTTPS origin.");
  const origin = new URL(raw);
  assert.ok(origin.protocol === "https:" && !origin.username && !origin.password && origin.href === origin.origin + "/", "Expected a clean HTTPS origin");
  console.log(JSON.stringify(await checkIngress(origin.origin)));
}
