import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { once } from "node:events";
const { io } = createRequire(new URL("../../apps/web/package.json", import.meta.url))("socket.io-client");
const { revision } = JSON.parse(
  readFileSync(new URL("../../packages/world-data/src/hinjewadi.json", import.meta.url)),
);
const p95 = (values) => Math.round([...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1]);
export async function pilotLoad({ apiOrigin, webOrigin, auth, adminSql }) {
  const actors = [],
    sockets = [],
    directory = [],
    send = [],
    delivery = [],
    pending = [];
  let pumping,
    measuring = false,
    minRoster = 24;
  async function request(actor, path, method = "GET", input) {
    const res = await fetch(webOrigin + "/api/v1/" + path, {
      method,
      headers: {
        Authorization: "Bearer " + actor.token,
        ...(input ? { "Content-Type": "application/json" } : {}),
      },
      body: input ? JSON.stringify(input) : undefined,
      signal: AbortSignal.timeout(5000),
    });
    assert.ok(res.ok, `${method} ${path} returned ${res.status}`);
    return res.json();
  }
  try {
    for (let i = 0; i < 24; i++) {
      const user = auth.user(`pilot-${i}@example.test`),
        actor = { id: user.id, token: auth.issue(user), seq: 0 };
      actors.push(actor);
      await request(actor, "me/onboarding", "PUT", {
        displayName: "Pilot " + i,
        avatarId: "banyan",
        listed: true,
      });
      if (i === 18) await sleep(61000);
      const s = io(apiOrigin + "/v1", {
        autoConnect: false,
        transports: ["websocket"],
        forceNew: true,
        reconnection: false,
        auth: { accessToken: actor.token, protocolVersion: 1 },
      });
      sockets.push(s);
      const connected = once(s, "connect", { signal: AbortSignal.timeout(5000) });
      s.connect();
      await connected;
      const join = await s
        .timeout(3000)
        .emitWithAck("world.join", { worldId: "hinjewadi", sceneRevision: revision });
      assert.equal(join.ok, true);
      actor.session = join.sessionId;
      s.on("world.snapshot", (frame) => {
        actor.roster = frame.players.length;
        if (measuring) minRoster = Math.min(minRoster, actor.roster);
      });
    }
    for (let i = 0; i < 24; i += 2) {
      const a = actors[i],
        b = actors[i + 1];
      await request(a, `relationships/${b.id}/actions`, "POST", { action: "request", expectedVersion: 0 });
      const accepted = await request(b, `relationships/${a.id}/actions`, "POST", {
        action: "accept",
        expectedVersion: 1,
      });
      a.thread = b.thread = accepted.conversationId;
    }
    adminSql(`WITH members AS (INSERT INTO pune.member(id) SELECT gen_random_uuid() FROM generate_series(1,9976) RETURNING id)
   INSERT INTO pune.profile(member_id,display_name,headline,avatar_id,listed) SELECT id,'Pune '||id,'Design','banyan',true FROM members; ANALYZE pune.profile; ANALYZE pune.member;`);
    assert.equal(adminSql("SELECT count(*) FROM pune.profile").trim(), "10000");
    assert.ok(actors.every((a) => a.roster === 24));
    pumping = setInterval(
      () =>
        actors.forEach((a, i) => {
          sockets[i].volatile.emit("world.input", {
            sessionId: a.session,
            seq: ++a.seq,
            moveX: Math.floor(a.seq / 15) % 2 ? 0.6 : -0.6,
            moveZ: 0,
            yaw: 0,
          });
        }),
      60,
    );
    const errors = [],
      start = performance.now();
    measuring = true;
    async function sample(n) {
      const i = Math.floor(n / 2) % 24,
        a = actors[i],
        t = performance.now();
      if (n % 2 === 0) {
        const page = await request(a, "people?q=pune&limit=20");
        assert.equal(page.items.length, 20);
        directory.push(performance.now() - t);
        return;
      }
      const clientMessageId = randomUUID(),
        path = `conversations/${a.thread}/messages`;
      const recipient = i ^ 1;
      // Hints contain no identifiers. Verify the matching committed row on the recipient's HTTP path.
      const controller = new AbortController();
      const hinted = once(sockets[recipient], "inbox.changed", {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
      });
      hinted.catch(() => {});
      try {
        const msg = await request(a, path, "POST", { text: "Pilot message", clientMessageId });
        send.push(performance.now() - t);
        await hinted;
        const history = await request(actors[recipient], path + "?afterSeq=" + (BigInt(msg.seq) - 1n));
        assert.ok(history.items.some((m) => m.clientMessageId === clientMessageId));
        delivery.push(performance.now() - t);
      } finally {
        controller.abort();
      }
    }
    for (let n = 0; n < 1200; n++) {
      await sleep(Math.max(0, start + n * 50 - performance.now()));
      pending.push(sample(n).catch((e) => errors.push(e.message)));
    }
    await Promise.all(pending);
    measuring = false;
    assert.deepEqual(errors.slice(0, 3), []);
    assert.equal(minRoster, 24);
    assert.ok(sockets.every((s) => s.connected));
    const result = {
      sceneRevision: revision,
      profiles: 10000,
      minRoster,
      commands: 1200,
      elapsedMs: Math.round(performance.now() - start),
      directorySamples: directory.length,
      sendSamples: send.length,
      deliverySamples: delivery.length,
      directoryP95Ms: p95(directory),
      sendP95Ms: p95(send),
      sendToRecipientReadP95Ms: p95(delivery),
    };
    console.log(JSON.stringify(result));
    assert.ok(
      result.directoryP95Ms <= 300 && result.sendP95Ms <= 300 && result.sendToRecipientReadP95Ms <= 1000,
      "Local latency budget exceeded",
    );
  } finally {
    clearInterval(pumping);
    for (const s of sockets) s.disconnect();
  }
}
