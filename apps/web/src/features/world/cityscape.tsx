"use client";

import { useLayoutEffect, useRef } from "react";
import { Color, type InstancedMesh, Object3D } from "three";

type Part = [number, number, number, number, number, number, string];
const blocks: Part[] = [];
const tanks: Part[] = [];
const crowns: Part[] = [];
const hills: Part[] = [];
const walls = ["#dcaa88", "#a9c4ba", "#dcb665", "#bc8f83", "#aabcca", "#dfa77e", "#e1d1ad"];
let seed = 1842;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}

// Repeat inexpensive mesh instances outside the playable block. Its Blender
// geometry, landmarks and collision manifest occupy the clear central lot.
for (let row = -4; row <= 4; row++) {
  for (let col = -4; col <= 4; col++) {
    const x = col * 29,
      z = row * 36;
    blocks.push([x + 14.5, -0.24, z, 3.6, 0.12, 36, "#626468"]);
    blocks.push([x, -0.24, z + 18, 29, 0.12, 3.6, "#626468"]);
    for (const off of [-12, -6, 0, 6, 12])
      blocks.push([x + 14.5, -0.16, z + off, 0.12, 0.025, 2.2, "#f1dfb2"]);
    if (col === 0 && row === 0) continue;
    blocks.push([x, -0.36, z, 25.3, 0.38, 32.3, "#cbbd9e"]);
    for (const dx of [-6, 6])
      for (const dz of [-8, 8]) {
        const bx = x + dx,
          bz = z + dz;
        const w = 6 + random() * 3,
          d = 8 + random() * 3,
          floors = 2 + Math.floor(random() * 4);
        const h = floors * 2.15;
        blocks.push([bx, h / 2 - 0.2, bz, w, h, d, walls[Math.floor(random() * walls.length)] ?? "#dcaa88"]);
        for (let f = 0; f < floors; f++) {
          const y = 1.15 + f * 2.15;
          blocks.push([bx, y + 0.7, bz, w + 0.24, 0.15, d + 0.24, "#ebdbc4"]);
          for (const side of [-1, 1]) {
            for (const wx of Math.abs(row) + Math.abs(col) < 4 ? [-0.3, 0, 0.3] : [0])
              blocks.push([bx + w * wx, y, bz + side * (d / 2 + 0.02), w * 0.16, 1.02, 0.08, "#415966"]);
            blocks.push([bx + side * (w / 2 + 0.02), y, bz, 0.08, 0.93, d * 0.64, "#526874"]);
          }
        }
        if (Math.abs(row) + Math.abs(col) < 5) {
          const awning = ["#bf684b", "#488679", "#dbaa51"][Math.floor(random() * 3)] ?? "#488679";
          blocks.push(
            [bx, 2.12, bz + d / 2 + 0.42, w * 0.86, 0.18, 0.94, awning],
            [bx, 0.77, bz + d / 2 + 0.06, w * 0.23, 1.6, 0.13, "#465353"],
          );
          for (let f = 1; f < floors; f += 2) {
            const y = f * 2.15;
            blocks.push(
              [bx - w * 0.18, y, bz + d / 2 + 0.3, w * 0.48, 0.13, 0.76, "#dccbb2"],
              [bx - w * 0.18, y + 0.55, bz + d / 2 + 0.67, w * 0.48, 0.12, 0.08, "#4f625d"],
            );
          }
        }
        blocks.push([bx, h - 0.12, bz, w + 0.2, 0.3, d + 0.2, "#e9dbc2"]);
        blocks.push([bx - w * 0.25, h + 0.54, bz + d * 0.18, w * 0.32, 1.1, d * 0.32, "#c5b292"]);
        tanks.push([bx + w * 0.24, h + 0.58, bz - d * 0.22, 0.65, 1.18, 0.65, "#454741"]);
      }
    if ((row + col) % 3 === 0) {
      const rx = x + 14.4,
        rz = z + 7;
      blocks.push(
        [rx, 0.54, rz, 1.2, 0.55, 2, "#36724f"],
        [rx, 1.35, rz, 1.34, 0.22, 2.05, "#edb53e"],
        [rx, 0.98, rz - 0.8, 1.13, 0.43, 0.12, "#436176"],
        [rx, 0.95, rz + 0.8, 1.14, 0.42, 0.14, "#327251"],
      );
      for (const offset of [-0.57, 0.57])
        for (const end of [-0.62, 0.62])
          blocks.push([rx + offset, 0.21, rz + end, 0.2, 0.43, 0.42, "#303337"]);
    }
    const tx = x + 10.8,
      tz = z - 1.7;
    blocks.push([tx, 1.1, tz, 0.4, 2.2, 0.4, "#795a43"]);
    crowns.push([tx, 3, tz, 2.6, 2.3, 2.5, "#759464"]);
  }
}
for (let i = 0; i < 32; i++) {
  const a = (2 * Math.PI * i) / 32;
  hills.push([175 * Math.cos(a), -8, 190 * Math.sin(a), 48, 18 + random() * 17, 48, "#94a69b"]);
}

function Batch({ parts, shape }: { parts: Part[]; shape: "box" | "tank" | "tree" }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const object = new Object3D(),
      color = new Color();
    parts.forEach(([x, y, z, w, h, d, tint], i) => {
      object.position.set(x, y, z);
      object.scale.set(w, h, d);
      object.updateMatrix();
      mesh.setMatrixAt(i, object.matrix);
      mesh.setColorAt(i, color.set(tint));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [parts]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, parts.length]}>
      {shape === "box" ? (
        <boxGeometry />
      ) : shape === "tank" ? (
        <cylinderGeometry args={[1, 1, 1, 8]} />
      ) : (
        <icosahedronGeometry args={[1, 0]} />
      )}
      <meshStandardMaterial roughness={1} />
    </instancedMesh>
  );
}

export function Cityscape() {
  return (
    <>
      <mesh position={[0, -0.7, 0]}>
        <boxGeometry args={[520, 0.5, 520]} />
        <meshStandardMaterial color="#a5b58c" />
      </mesh>
      <Batch parts={blocks} shape="box" />
      <Batch parts={tanks} shape="tank" />
      <Batch parts={crowns} shape="tree" />
      <Batch parts={hills} shape="tree" />
    </>
  );
}
