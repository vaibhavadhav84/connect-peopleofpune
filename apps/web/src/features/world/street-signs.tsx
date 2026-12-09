"use client";

import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";

function Sign({
  text,
  position,
  width,
  yaw = 0,
}: {
  text: string;
  position: [number, number, number];
  width: number;
  yaw?: number;
}) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 104;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.fillStyle = "#28453d";
      ctx.fillRect(0, 0, 512, 104);
      ctx.strokeStyle = "#e8ca95";
      ctx.lineWidth = 6;
      ctx.strokeRect(7, 7, 498, 90);
      ctx.font = "bold 48px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#fff3d5";
      ctx.fillText(text, 256, 53, 470);
    }
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    return map;
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <mesh position={position} rotation={[0, yaw, 0]}>
      <planeGeometry args={[width, (width * 104) / 512]} />
      <meshBasicMaterial map={texture} />
    </mesh>
  );
}
export function StreetSigns() {
  return (
    <>
      <Sign text="HINJEWADI" position={[0, 3.46, 6.46]} width={2.5} />
      <Sign text="कटिंग चहा · CHAI" position={[2.28, 2.14, 0]} yaw={-Math.PI / 2} width={2.5} />
      <Sign text="BUS STOP" position={[-3, 2.8, -4.42]} width={1.8} />
    </>
  );
}
