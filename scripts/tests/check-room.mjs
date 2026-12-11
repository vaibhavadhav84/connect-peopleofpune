import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { setTimeout as sleep } from "node:timers/promises";
import { readFileSync } from "node:fs";
const { io } = createRequire(new URL("../../apps/web/package.json", import.meta.url))("socket.io-client");
const { revision } = JSON.parse(
  readFileSync(new URL("../../packages/world-data/src/hinjewadi.json", import.meta.url)),
);
const descriptor = { worldId: "hinjewadi", sceneRevision: revision };

export async function checkRoom(origin, auth, adminSql) {
  const clients = [];
  async function member(n) {
    const account = auth.user(`room-${n}@example.test`),
      token = auth.issue(account);
    const response = await fetch(origin + "/api/v1/me/onboarding", {
      method: "PUT",
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: "Walker " + n, avatarId: n % 2 ? "monsoon" : "banyan" }),
    });
    assert.ok(response.ok);
    return { account, token };
  }
  async function connect(member) {
    const socket = io(origin + "/v1", {
      transports: ["websocket"],
      forceNew: true,
      reconnection: false,
      auth: { protocolVersion: 1, accessToken: member.token },
    });
    clients.push(socket);
    await new Promise((resolve, reject) => {
      socket.once("connect", resolve);
      socket.once("connect_error", reject);
    });
    return socket;
  }
  const join = (socket) => socket.timeout(3000).emitWithAck("world.join", descriptor);
  try {
    const one = await member(1),
      two = await member(2);
    const a = await connect(one),
      b = await connect(two);
    const first = await join(a),
      second = await join(b);
    assert.equal(first.sessionId, (await join(a)).sessionId);
    assert.equal(second.snapshot.players.length, 2);
    let frameA, frameB;
    a.on("world.snapshot", (value) => {
      frameA = value;
    });
    b.on("world.snapshot", (value) => {
      frameB = value;
    });
    const deadline=Date.now()+12000;
    for(let seq=1;Date.now()<deadline;seq++){
      const players=frameA?.players ?? [];
      if(players.length===2 && players.every(p=>Math.abs(p.position[2])<1))break;
      for(const [socket,session,id] of [[a,first,one.account.id],[b,second,two.account.id]]){
        const z=players.find(p=>p.id===id)?.position[2]??10;
        socket.volatile.emit("world.input",{sessionId:session.sessionId,seq,moveX:0,moveZ:Math.abs(z)<0.5?0:-Math.sign(z),yaw:0});
      }
      await sleep(55);
    }
    await sleep(350);
    for (const frame of [frameA, frameB]) {
      assert.equal(frame.players.length, 2);
      for (const player of frame.players) assert.ok(Math.abs(player.position[2]) < 2.4, "reach tea stall");
    }
    const blockURL=origin+"/api/v1/me/blocks/"+two.account.id;
    const block=method=>fetch(blockURL,{method,headers:{Authorization:"Bearer "+one.token}});
    assert.equal((await block("PUT")).status,204);
    await sleep(180);
    assert.deepEqual(frameA.players.map(p=>p.id),[one.account.id]);
    assert.deepEqual(frameB.players.map(p=>p.id),[two.account.id]);
    assert.equal((await join(b)).snapshot.players.length,1);
    assert.equal((await block("DELETE")).status,204);
    await sleep(180);
    assert.equal(frameA.players.length,2);
    const replacement = await connect(one);
    const handover = await join(replacement);
    assert.notEqual(handover.sessionId, first.sessionId);
    assert.equal(handover.snapshot.players.length, 2);
    assert.equal(
      (await a.timeout(3000).emitWithAck("world.leave", { sessionId: first.sessionId })).error.code,
      "SESSION_INVALID",
    );
    replacement.disconnect();
    await sleep(200);
    assert.equal(frameB.players.length, 1);
    const rejoined = await join(await connect(one));
    assert.equal(rejoined.snapshot.players.length, 2);
    assert.notEqual(rejoined.sessionId, handover.sessionId);
    for (let n = 3; n <= 25; n++) {
      // Respect the production handshake budget for this single loopback address.
      if (n === 17) await sleep(61000);
      const reply = await join(await connect(await member(n)));
      if (n <= 24) assert.equal(reply.snapshot.players.length, n);
      else assert.equal(reply.error.code, "ROOM_FULL");
    }
    const ended = new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Suspension was not observed")), 8000);
      b.once("session.ended", (value) => {
        clearTimeout(timeout);
        resolve(value);
      });
    });
    const mod=await member("moderator");
    adminSql("UPDATE pune.member SET role='moderator' WHERE id=:'id'::uuid",{id:mod.account.id});
    const post=(path,token,data)=>fetch(origin+"/api/v1/"+path,{method:"POST",headers:{authorization:"Bearer "+token,"content-type":"application/json"},body:JSON.stringify(data)});
    const report=await post("reports",one.token,{targetId:two.account.id,clientReportId:crypto.randomUUID(),category:"other"});
    assert.equal(report.status,201);
    const decision=await post("moderation/reports/"+(await report.json()).id+"/resolution",auth.issue(mod.account,{aal:"aal2"}),{decision:"suspend",reason:"Room fixture"});
    assert.equal(decision.status,200);
    assert.deepEqual(await ended, { reason: "forbidden" });
    console.log(
      "Passed two-member tea-stall walk, controller handover, disconnect, rejoin and 24-member capacity.",
    );
  } finally {
    for (const client of clients) client.disconnect();
  }
}
