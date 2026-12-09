import { hinjewadi } from "@people-of-pune/world-data/scene";

export function drawWalkMap(canvas: HTMLCanvasElement, x: number, z: number, yaw: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width,
    h = canvas.height,
    scale = 4;
  const px = (n: number) => w / 2 + n * scale;
  const pz = (n: number) => h / 2 + n * scale;
  ctx.fillStyle = "#273b42";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#a39677";
  ctx.fillRect(px(-12.5), pz(-16), 25 * scale, 32 * scale);
  ctx.fillStyle = "#4c5559";
  ctx.fillRect(px(-9), pz(-16), 4 * scale, 32 * scale);
  for (const solid of hinjewadi.colliders) {
    const [cx, , cz] = solid.center,
      [sx, , sz] = solid.size;
    if (cx === undefined || cz === undefined || sx === undefined || sz === undefined || (sx > 20 && sz > 20))
      continue;
    ctx.fillStyle = "#4e645e";
    ctx.fillRect(px(cx - sx / 2), pz(cz - sz / 2), sx * scale, sz * scale);
  }
  for (const p of hinjewadi.landmarks) {
    ctx.fillStyle = "#ffca5c";
    ctx.beginPath();
    ctx.arc(px(p.x), pz(p.z), 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(px(x), pz(z));
  ctx.rotate(-yaw);
  ctx.fillStyle = "white";
  ctx.strokeStyle = "#212839";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(5, 5);
  ctx.lineTo(0, 3);
  ctx.lineTo(-5, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
