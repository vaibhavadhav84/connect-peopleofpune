export function walkControls() {
  const keys = new Set<string>();
  return {
    keys, stickX: 0, stickZ: 0, yaw: 0, pitch: .32,
    clear() { keys.clear(); this.stickX = 0; this.stickZ = 0; },
    tilt(amount: number) { this.pitch = Math.min(.95, Math.max(.08, this.pitch + amount)); },
    movement() {
      const held = (a: string, b: string) => Number(keys.has(a) || keys.has(b));
      const x = held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft") + this.stickX;
      const z = held("KeyS", "ArrowDown") - held("KeyW", "ArrowUp") + this.stickZ;
      const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
      return { x: x * c + z * s, z: z * c - x * s };
    },
  };
}
export type WalkControls = ReturnType<typeof walkControls>;
