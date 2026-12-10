"use client";

import { useLoader } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ExtrudeGeometry,
  FileLoader,
  Float32BufferAttribute,
  Matrix4,
  Shape,
  IcosahedronGeometry,
  CylinderGeometry,
  Vector2,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

type Coordinates = [number, number];
type MapFeature = {
  id: string;
  properties: Record<string, string>;
  geometry:
    | { type: "Polygon"; coordinates: Coordinates[][] }
    | { type: "LineString"; coordinates: Coordinates[] };
};
type LocalMap = { origin: Coordinates; features: MapFeature[] };

function measuredGeometry(data: LocalMap) {
  const [lon, lat] = data.origin;
  const project = ([x, y]: Coordinates) =>
    new Vector2((x - lon) * 111320 * Math.cos((lat * Math.PI) / 180), (lat - y) * 111320);
  const meshes: BufferGeometry[] = [];
  function add(geometry: BufferGeometry, tint: string) {
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    flat.deleteAttribute("uv");
    const color = new Color(tint);
    const colors = new Float32Array(flat.getAttribute("position").count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    flat.setAttribute("color", new Float32BufferAttribute(colors, 3));
    meshes.push(flat);
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    angle: number,
    color: string,
  ) {
    const g = new BoxGeometry(w, h, d);
    g.applyMatrix4(new Matrix4().makeRotationY(angle));
    add(g.translate(x, y, z), color);
  }
  for (const f of data.features) {
    const p = f.properties;
    if (f.geometry.type === "LineString") {
      const pts = f.geometry.coordinates.map(project);
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1]!,
          b = pts[i]!,
          dx = b.x - a.x,
          dz = b.y - a.y;
        const width =
          p.highway === "primary" ? 10 : p.highway === "tertiary" ? 7 : p.highway === "service" ? 3.3 : 5;
        const x = (a.x + b.x) / 2,
          z = (a.y + b.y) / 2,
          rotation = -Math.atan2(dz, dx),
          length = a.distanceTo(b);
        box(x, -0.4, z, length + 0.15, 0.12, width + 1.6, rotation, "#b9ab94");
        box(x, -0.3, z, length + 0.2, 0.09, width, rotation, "#57575a");
        if (width > 6)
          for (let offset = 2; offset < length - 2; offset += 8) {
            const t = offset / length;
            box(a.x + dx * t, -0.242, a.y + dz * t, 2.3, 0.015, 0.13, rotation, "#eadfc6");
          }
      }
      continue;
    }
    const points = f.geometry.coordinates[0]!.slice(0, -1).map(project);
    // Keep the original collision-tested playable lot clear.
    const xs = points.map((v) => v.x),
      zs = points.map((v) => v.y);
    if (Math.min(...xs) < 13 && Math.max(...xs) > -13 && Math.min(...zs) < 16.5 && Math.max(...zs) > -16.5)
      continue;
    const shape = new Shape(points.map((v) => new Vector2(v.x, -v.y)));
    const outline = (h: number) =>
      new ExtrudeGeometry(shape, { depth: h, bevelEnabled: false }).rotateX(-Math.PI / 2);
    if (!p.building) {
      add(
        outline(0.04).translate(0, -0.48, 0),
        p.leisure === "swimming_pool" ? "#639aa6" : p.leisure === "pitch" ? "#a9af73" : "#839967",
      );
      if (p.leisure === "garden" || p.landuse === "grass") {
        // Decorative planting follows the mapped green area; individual trees are illustrative.
        const centre = points.reduce((sum, v) => sum.add(v), new Vector2()).divideScalar(points.length);
        for (const [i, v] of points.entries()) {
          if (i % 3 !== 0) continue;
          const root = v.clone().lerp(centre, 0.21);
          box(root.x, 1.1, root.y, 0.38, 2.6, 0.38, 0, "#766049");
          add(new IcosahedronGeometry(2.4, 1).scale(1, 1.16, 1).translate(root.x, 3.5, root.y), "#718e62");
        }
      }
      continue;
    }
    const seed = Number(f.id.split("/")[1]);
    const height =
      Number.parseFloat(p.height ?? "") ||
      Number(p["building:levels"]) * 3.2 ||
      (p.building === "retail" ? 7 : p.building === "apartments" ? 16 : 6.4 + (seed % 3) * 3.2);
    add(outline(height), ["#cfbaa2", "#e1c8a5", "#d9a989", "#bfcbc2"][seed % 4] ?? "#cfbaa2");
    add(outline(0.28).translate(0, height, 0), "#e2dbca");
    const centre = points.reduce((sum, v) => sum.add(v), new Vector2()).divideScalar(points.length);
    // Place a roof detail only when its centre is inside this footprint.
    const inside = points.reduce((odd, a, i) => {
      const b = points[(i + 1) % points.length]!;
      return a.y > centre.y !== b.y > centre.y &&
        centre.x < ((b.x - a.x) * (centre.y - a.y)) / (b.y - a.y) + a.x
        ? !odd
        : odd;
    }, false);
    if (inside && Math.max(...xs) - Math.min(...xs) > 9) {
      box(centre.x, height + 0.85, centre.y, 3.1, 1.5, 2.2, 0, "#bdb3a2");
      add(new CylinderGeometry(0.7, 0.76, 1.15, 12).translate(centre.x, height + 2.16, centre.y), "#4c514d");
    }
    for (let i = 0; i < points.length; i++) {
      const a = points[i]!,
        b = points[(i + 1) % points.length]!,
        length = a.distanceTo(b);
      if (length < 3) continue;
      const dx = b.x - a.x,
        dz = b.y - a.y,
        angle = -Math.atan2(dz, dx);
      const bays = Math.floor(length / 3.4);
      box((a.x + b.x) / 2, height + 0.45, (a.y + b.y) / 2, length, 0.52, 0.16, angle, "#d1c6b3");
      for (let y = 1.7; y < height - 1; y += 3.2)
        for (let n = 0; n < bays; n++) {
          const t = (n + 0.5) / bays;
          box(
            a.x + t * dx,
            y,
            a.y + t * dz,
            Math.min(2.1, (length / bays) * 0.7),
            1.25,
            0.13,
            angle,
            "#536c73",
          );
        }
    }
  }
  const merged = mergeGeometries(meshes);
  for (const m of meshes) m.dispose();
  return merged;
}

export function Cityscape() {
  const raw = useLoader(FileLoader, "/world/hinjewadi-map.json");
  const geometry = useMemo(() => measuredGeometry(JSON.parse(String(raw)) as LocalMap), [raw]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <>
      <mesh position={[0, -0.8, 0]}>
        <boxGeometry args={[1200, 0.6, 1200]} />
        <meshStandardMaterial color="#9da884" />
      </mesh>
      <mesh geometry={geometry}>
        <meshStandardMaterial vertexColors roughness={0.92} />
      </mesh>
    </>
  );
}
