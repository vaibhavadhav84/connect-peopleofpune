import { installWriteAudit, statsByOperation, difference } from "./write-audit.mjs";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium, expect } from "@playwright/test";

const { io } = createRequire(new URL("../../apps/web/package.json", import.meta.url))("socket.io-client");
const { revision } = JSON.parse(
  readFileSync(new URL("../../packages/world-data/src/hinjewadi.json", import.meta.url)),
);
const duration = (process.argv.includes("--diagnostic") ? 2 : 30) * 60 * 1000;

export async function checkSoak({ apiOrigin, webOrigin, realtimeOrigin, auth, adminSql, api }) {
  const bots = [],
    events = [],
    samples = [];
  let pumping,
    browser,
    seqMark = 0;
  const report = {
    sceneRevision: revision,
    durationMs: duration,
    impairment: "Linux netem on isolated TCP loopback: 40ms each way, 1% IP packet loss",
    memory: samples,
  };
  const audited = installWriteAudit(adminSql);
  async function memory(label) {
    const response = once(api, "message");
    api.send("memory");
    samples.push({
      label,
      at: new Date().toISOString(),
      ...(await response)[0],
    });
  }
  async function connect(bot) {
    const socket = io(realtimeOrigin + "/v1", {
      transports: ["websocket"],
      reconnection: false,
      forceNew: true,
      autoConnect: false,
      auth: { protocolVersion: 1, accessToken: bot.token },
    });
    await new Promise((ok, fail) => {
      socket.once("connect", ok);
      socket.once("connect_error", fail);
      socket.connect();
    });
    bot.socket = socket;
    const reply = await socket.timeout(3000).emitWithAck("world.join", {
      worldId: "hinjewadi",
      sceneRevision: revision,
    });
    assert.equal(reply.ok, true);
    bot.session = reply.sessionId;
    bot.seq = 0;
    bot.frame = reply.snapshot;
    socket.on("world.snapshot", (frame) => {
      bot.frame = frame;
      bot.receivedAt = Date.now();
    });
  }
  try {
    await memory("startup");
    for (let n = 0; n < 23; n++) {
      const account = auth.user(`soak-${n}@example.test`),
        token = auth.issue(account);
      const r = await fetch(apiOrigin + "/api/v1/me/onboarding", {
        method: "PUT",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          displayName: "Walker " + n,
          avatarId: "banyan",
        }),
      });
      assert.ok(r.ok);
      const bot = { id: account.id, token };
      bots.push(bot);
      if (n === 18) await sleep(61000);
      await connect(bot);
    }
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
      args: ["--enable-unsafe-swiftshader"],
    });
    const page = await browser.newPage({
      viewport: { width: 960, height: 640 },
      reducedMotion: "reduce",
    });
    await page.addInitScript((id) => {
      const devtools = new EventTarget();
      window.__THREE_DEVTOOLS__ = devtools;
      window.soakTurns = [];
      window.soakReceived = {};
      const Ws = window.WebSocket;
      window.WebSocket = class extends Ws {
        constructor(...args) {
          super(...args);
          this.addEventListener("message", ({ data }) => {
            if (typeof data !== "string" || !data.startsWith('42/v1,["world.snapshot",')) return;
            const peer = JSON.parse(data.slice(6))[1].players.find((p) => p.id === id);
            if (peer) window.soakReceived[Math.round(peer.yaw * 10000)] ??= Date.now();
          });
        }
      };
      let lastYaw, lastX;
      devtools.addEventListener("observe", (event) => {
        const scene = event.detail;
        if (!scene.isScene) return;
        scene.onAfterRender = (_renderer, _scene, camera) => {
          const peer = scene.getObjectByName("member-" + id);
          if (!peer) return;
          const projected = peer.position.clone().project(camera);
          const yaw = peer.rotation.y;
          if (
            lastX !== undefined &&
            yaw !== lastYaw &&
            Math.abs(yaw) > 1 &&
            Math.sign(peer.position.x - lastX) === Math.sign(-yaw) &&
            Math.abs(projected.x) < 1 &&
            Math.abs(projected.y) < 1 &&
            Math.abs(projected.z) < 1
          ) {
            window.soakTurns.push({ yaw, at: Date.now() });
            lastYaw = yaw;
          }
          lastX = peer.position.x;
        };
      });
    }, bots[0].id);
    await page.goto(webOrigin + "/account");
    const email = "soak-browser@example.test";
    await page.getByLabel("Email address").fill(email);
    await page.getByRole("button", { name: "Send code", exact: true }).click();
    await page.getByLabel("Verification code").fill(auth.codeFor(email));
    await page.getByRole("button", { name: "Verify code", exact: true }).click();
    await page.getByLabel("Display name").fill("Browser observer");
    await page.getByRole("button", { name: "Create profile" }).click();
    await page.getByRole("link", { name: "Explore Hinjewadi" }).click();
    await page.getByRole("button", { name: "Enter 3D walk" }).click();
    await expect(page.locator(".walk-location")).toHaveText("Promenade", {
      timeout: 45000,
    });
    const stage = page.getByRole("application");
    await stage.focus();
    await sleep(2000);
    assert.equal(bots[0].frame.players.length, 24);
    await memory("full-warm");
    api.send({ probe: bots[0].id, receiver: auth.user(email).id });
    report.setupRows = audited();
    const statsBefore = statsByOperation(adminSql);
    const start = performance.now();
    report.startedAt = new Date().toISOString();
    let lastDirection = 0,
      expectedYaw = 0,
      probeSign = 1;
    let minRoster = 24,
      maxGap = 0;
    const bounds = new Map();
    pumping = setInterval(() => {
      const elapsed = performance.now() - start;
      const bucket = Math.floor(elapsed / 900);
      for (const [n, bot] of bots.entries()) {
        if (!bot.socket.connected) continue;
        const sign = (bucket + n) % 2 ? -1 : 1;
        // The probe stays in front of the observing camera; other peers walk a small circuit.
        const observed = bot.frame.players.find((p) => p.id === bot.id)?.position;
        if (n === 0 && observed) {
          if (observed[0] > 0.85) probeSign = -1;
          else if (observed[0] < -0.85) probeSign = 1;
        }
        const moveX = n === 0 ? probeSign * 0.55 : sign * 0.65;
        const moveZ =
          n === 0 ? (elapsed < 1500 ? -0.8 : 0) : (Math.floor(elapsed / 1800) + n) % 2 ? 0.4 : -0.4;
        if (n === 0 && probeSign !== lastDirection) {
          expectedYaw = -probeSign * (1.25 + (++seqMark % 8000) / 10000);
          events.push({ yaw: expectedYaw, at: Date.now() });
          lastDirection = probeSign;
        }
        const yaw = n === 0 ? expectedYaw : Math.atan2(-moveX, -moveZ);
        bot.socket.volatile.emit("world.input", {
          sessionId: bot.session,
          seq: ++bot.seq,
          moveX,
          moveZ,
          yaw,
        });
      }
    }, 52);
    // Move the rendering member sideways over a short reversible path.
    let browserKey = "d";
    await page.keyboard.down(browserKey);
    let lastLog = -1;
    while (performance.now() - start < duration) {
      await sleep(450);
      const viewer = bots[1].frame.players.find((p) => p.id === auth.user(email).id);
      if (
        viewer &&
        ((viewer.position[0] > 0.55 && browserKey === "d") ||
          (viewer.position[0] < -0.55 && browserKey === "a"))
      ) {
        await page.keyboard.up(browserKey);
        browserKey = browserKey === "d" ? "a" : "d";
        await page.keyboard.down(browserKey);
      }
      const frame = bots[1].frame;
      minRoster = Math.min(minRoster, frame.players.length);
      maxGap = Math.max(maxGap, Date.now() - (bots[1].receivedAt ?? start));
      for (const p of frame.players) {
        const b = bounds.get(p.id) ?? [p.position[0], p.position[0], p.position[2], p.position[2]];
        b[0] = Math.min(b[0], p.position[0]);
        b[1] = Math.max(b[1], p.position[0]);
        b[2] = Math.min(b[2], p.position[2]);
        b[3] = Math.max(b[3], p.position[2]);
        bounds.set(p.id, b);
      }
      const minute = Math.floor((performance.now() - start) / 60000);
      if (minute !== lastLog) {
        lastLog = minute;
        const seen = await page.evaluate(() => window.soakTurns.length);
        console.log(
          JSON.stringify({
            minute,
            roster: frame.players.length,
            renderedTurns: seen,
            probes: events.length,
          }),
        );
        if (minute % 5 === 0) await memory("minute-" + minute);
      }
    }
    clearInterval(pumping);
    await page.keyboard.up(browserKey);
    await sleep(1000);
    report.elapsedMs = Math.round(performance.now() - start);
    report.minRoster = minRoster;
    report.movingMembers = [...bounds.values()].filter(
      (b) => Math.hypot(b[1] - b[0], b[3] - b[2]) > 0.25,
    ).length;
    const seen = await page.evaluate(() => window.soakTurns);
    const times = new Map(seen.map((v) => [Math.round(v.yaw * 10000), v.at]));
    const latencies = events
      .map((e) => {
        const t = times.get(Math.round(e.yaw * 10000));
        return t === undefined ? Infinity : t - e.at;
      })
      .sort((a, b) => a - b);
    const p95 = latencies[Math.ceil(0.95 * latencies.length) - 1];
    Object.assign(report, {
      renderProbes: events.length,
      missedProbes: latencies.filter((v) => !Number.isFinite(v)).length,
      inputToRenderedP95Ms: Number.isFinite(p95) ? p95 : "unobserved",
      maxObservedSnapshotAgeMs: maxGap,
      movementWritesByOperation: difference(audited(), report.setupRows),
      asyncStatsDelta: difference(statsByOperation(adminSql), statsBefore),
    });
    report.movementRowWrites = Object.values(report.movementWritesByOperation).reduce((sum, n) => sum + n, 0);
    const reply = once(api, "message");
    api.send("trace");
    const [server] = await reply;
    const rx = await page.evaluate(() => window.soakReceived);
    const intervals = {
      sendToServer: [],
      serverToTick: [],
      tickToSnapshot: [],
      snapshotToBrowser: [],
      browserToRendered: [],
    };
    for (const event of events) {
      const key = Math.round(event.yaw * 10000),
        stamp = server[key];
      if (!stamp) continue;
      const stages = [event.at, stamp.received, stamp.applied, stamp.snapshot, rx[key], times.get(key)];
      Object.values(intervals).forEach((values, i) => {
        if (Number.isFinite(stages[i + 1]) && Number.isFinite(stages[i]))
          values.push(stages[i + 1] - stages[i]);
      });
    }
    report.stageMs = Object.fromEntries(
      Object.entries(intervals).map(([stage, values]) => {
        values.sort((a, b) => a - b);
        return [
          stage,
          {
            n: values.length,
            p50: values[Math.floor(values.length * 0.5)],
            p95: values[Math.ceil(values.length * 0.95) - 1],
          },
        ];
      }),
    );
    const lost = bots.at(-1),
      oldSession = lost.session;
    const silentAt = performance.now();
    lost.socket.io.engine.transport.ws._socket.pause();
    while (bots[0].frame.players.some((p) => p.id === lost.id) && performance.now() - silentAt < 35000)
      await sleep(50);
    report.silentRemovalMs = Math.round(performance.now() - silentAt);
    assert.ok(!bots[0].frame.players.some((p) => p.id === lost.id));
    lost.socket.disconnect();
    await connect(lost);
    report.rejoinUnique =
      lost.frame.players.length === 24 &&
      new Set(lost.frame.players.map((p) => p.id)).size === 24 &&
      lost.session !== oldSession;
    await memory("full-final");
    await page.getByRole("button", { name: "Leave walk" }).click();
    for (const b of bots) b.socket.disconnect();
    await sleep(5000);
    await memory("drained-gc");
    report.completedAt = new Date().toISOString();
    console.log(JSON.stringify(report));
    if (process.env.SOAK_RESULT)
      writeFileSync(process.env.SOAK_RESULT, JSON.stringify(report, null, 2) + "\n");
    assert.ok(
      minRoster === 24 &&
        report.movingMembers === 24 &&
        p95 <= 250 &&
        report.movementRowWrites === 0 &&
        report.silentRemovalMs <= 30000 &&
        report.rejoinUnique,
      "One or more soak acceptance checks missed; see recorded measurements",
    );
  } finally {
    clearInterval(pumping);
    for (const bot of bots) bot.socket?.disconnect();
    await browser?.close();
  }
}
