import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout } from "node:timers/promises";

async function freePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

function launch(args, cwd, env = {}) {
  const child = spawn(process.execPath, args, {
    cwd, env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", ...env }, stdio: "inherit",
  });
  return { child, closed: once(child, "close") };
}

async function waitForStatus(url, status, child) {
  for (let attempt = 0; attempt < 150; attempt++) {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Process exited before ${url} returned ${status}`);
    }
    const response = await fetch(url, { signal: AbortSignal.timeout(2000) }).catch(() => null);
    if (response?.status === status) return response;
    await response?.body?.cancel();
    await setTimeout(100);
  }
  throw new Error(`Timed out waiting for ${status} from ${url}`);
}

const invalid = launch(["dist/main.js"], "apps/api", { API_PORT: "invalid" });
assert.deepEqual(await invalid.closed, [1, null], "Invalid configuration must fail before listen");

const apiPort = await freePort();
const api = launch(["dist/main.js"], "apps/api", { API_HOST: "127.0.0.1", API_PORT: String(apiPort) });
const children = [api];
try {
  const base = `http://127.0.0.1:${apiPort}/health`;
  const live = await waitForStatus(`${base}/live`, 200, api.child);
  assert.deepEqual(await live.json(), { status: "ok" });
  assert.equal(live.headers.get("cache-control"), "no-store");
  const ready = await waitForStatus(`${base}/ready`, 200, api.child);
  assert.deepEqual(await ready.json(), { status: "ready" });

  const port = await freePort();
  const web = launch(["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], "apps/web");
  children.push(web);
  const origin = `http://127.0.0.1:${port}`;
  const home = await waitForStatus(origin, 200, web.child);
  const html = await home.text();
  assert.match(html, /<h1 aria-label="People of Pune">Pune<\/h1>/);
  const stylesheet = html.match(/href="([^"]+\.css[^"]*)"/)?.[1];
  assert.ok(stylesheet, "Expected a compiled stylesheet");
  const css = await fetch(new URL(stylesheet.replaceAll("&amp;", "&"), origin));
  assert.equal(css.status, 200);
  assert.match(await css.text(), /height:100svh/);

  api.child.kill("SIGTERM");
  const draining = await waitForStatus(`${base}/ready`, 503, api.child);
  assert.deepEqual(await draining.json(), { status: "unavailable" });
  const liveDuringDrain = await fetch(`${base}/live`);
  assert.equal(liveDuringDrain.status, 200);
  assert.deepEqual(await liveDuringDrain.json(), { status: "ok" });
  await api.closed;
  console.log("Passed production web, static CSS, configuration, liveness, readiness and drain checks.");
} finally {
  for (const { child, closed } of children) {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    await closed;
  }
}
