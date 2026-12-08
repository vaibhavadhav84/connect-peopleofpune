import description from "./hinjewadi.json" with { type: "json" };

export const hinjewadi = description;
export function landmarkAt(x: number, z: number) {
  return hinjewadi.landmarks.find((point) => Math.hypot(x - point.x, z - point.z) < 2.4)?.name;
}
