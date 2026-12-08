import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hinjewadi as scene, landmarkAt } from "../dist/scene.js";
import { createWalk, loadPhysics } from "../dist/physics.js";

await loadPhysics();
test("the shipping model matches the scene revision and contains only embedded geometry", () => {
  const bytes = readFileSync(new URL(`../../../apps/web/public${scene.model}`, import.meta.url));
  assert.equal(createHash("sha256").update(bytes).digest("hex"), scene.sha256);
  assert.match(scene.revision, /^[a-f0-9]{64}$/);
  assert.equal(bytes.readUInt32LE(0), 0x46546c67);
  assert.equal(bytes.readUInt32LE(4), 2);
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const gltf = JSON.parse(bytes.toString("utf8",20,20+bytes.readUInt32LE(12)));
  assert.ok(gltf.meshes.length > 0);
  assert.ok(gltf.buffers.every((buffer) => !buffer.uri));
  assert.equal(gltf.images?.length ?? 0, 0);
  for (const solid of scene.colliders) {
    assert.ok(solid.center.every(Number.isFinite));
    assert.ok(solid.size.every((n) => Number.isFinite(n) && n > 0));
  }
});

test("fixed steps reach each landmark, stop at the boundary and shorten the camera at the gate", () => {
  const walk = createWalk();
  try {
    const visited = new Set();
    let p = walk.position();
    for (let i=0; i<230; i++) {
      p = walk.step(0,-1);
      const point = landmarkAt(p.x,p.z);
      if (point) visited.add(point);
    }
    assert.deepEqual([...visited], scene.landmarks.map((point) => point.name));
    assert.ok(p.z > -15.2 && p.z < -14.5);
    assert.ok(Math.abs(p.y - scene.radius - scene.halfHeight) < .1);
    assert.ok(Math.abs(p.x) < .1);
    const stopped = walk.step(0,-1);
    assert.ok(Math.abs(stopped.z - p.z) < .01);
    const fraction = walk.cameraFraction({x:0,y:1.5,z:5.8},{x:3.8,y:0,z:0});
    assert.ok(fraction > .4 && fraction < .6);
  } finally { walk.dispose(); }
});

test("diagonal input has the same horizontal speed and zero input holds position", () => {
  const walk = createWalk();
  try {
    const start = walk.step(0,0);
    const end = walk.step(1,1);
    assert.ok(Math.abs(Math.hypot(end.x-start.x,end.z-start.z) - scene.speed*scene.tick) < .005);
    const still = walk.step(0,0);
    assert.ok(Math.hypot(still.x-end.x,still.z-end.z) < .001);
  } finally { walk.dispose(); }
});
