import RAPIER from "@dimforge/rapier3d-compat";
import { hinjewadi as scene } from "./scene.js";

let initialized: Promise<void> | undefined;
export async function loadPhysics() {
  initialized ??= RAPIER.init().catch((error: unknown) => {
    initialized = undefined;
    throw error;
  });
  await initialized;
}

function vector(values: number[]) {
  const [x, y, z] = values;
  if (x === undefined || y === undefined || z === undefined) throw new Error("Expected three world coordinates");
  return { x, y, z };
}

export function createWalk() {
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = scene.tick;
  for (const shape of scene.colliders) {
    const p = vector(shape.center);
    const s = vector(shape.size);
    world.createCollider(RAPIER.ColliderDesc.cuboid(s.x / 2, s.y / 2, s.z / 2).setTranslation(p.x, p.y, p.z));
  }
  const spawn = vector(scene.spawn);
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y, spawn.z));
  const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(scene.halfHeight, scene.radius), body);
  const controller = world.createCharacterController(.015);
  const cameraProbe = new RAPIER.Ball(.16);
  world.step();
  return {
    restore(position: [number, number, number]) {
      const [x,y,z]=position;
      body.setTranslation({x,y,z},true);
      body.setNextKinematicTranslation({x,y,z});
      world.step();
    },
    position: () => body.translation(),
    step(x: number, z: number) {
      const scale = scene.speed * scene.tick / Math.max(1, Math.hypot(x, z));
      controller.computeColliderMovement(capsule, { x: x * scale, y: -.12, z: z * scale });
      const delta = controller.computedMovement();
      const p = body.translation();
      body.setNextKinematicTranslation({ x: p.x + delta.x, y: p.y + delta.y, z: p.z + delta.z });
      world.step();
      return body.translation();
    },
    cameraFraction(origin: RAPIER.Vector, offset: RAPIER.Vector) {
      const hit = world.castShape(origin, { x: 0, y: 0, z: 0, w: 1 }, offset, cameraProbe,
        .02, 1, true, undefined, undefined, capsule);
      return hit ? Math.max(0, hit.time_of_impact - .01) : 1;
    },
    dispose: () => world.free(),
  };
}
