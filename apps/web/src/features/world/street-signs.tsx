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
      {[-2.6,2.6].map(x=><group key={x} position={[x,2.5,6.28]}>
        <mesh><boxGeometry args={[.24,.46,.12]}/><meshStandardMaterial color="#383738"/></mesh>
        <mesh position={[0,0,.075]}><boxGeometry args={[.17,.34,.04]}/><meshBasicMaterial color="#ffe6ae"/></mesh>
        <pointLight position={[0,.12,.4]} color="#ffd39b" intensity={8} distance={5}/>
      </group>)}
      {[[6.31,6,4],[-8.45,6,4],[6.25,-7,6],[-8.45,-7,5]].map(([x,z,height])=>
        <group key={x+":"+z} position={[x!,0,z!]}>
          {Array.from({length:Math.floor(height!/2)},(_,row)=>
            [-1.4,0,1.4].map((bay,index)=><group key={row+":"+bay} position={[0,1.4+row*1.8,bay]}>
              <mesh><boxGeometry args={[.14,1.18,1.14]}/><meshStandardMaterial color="#333a43"/></mesh>
              <mesh position={[x!>0?-.09:.09,0,0]}><boxGeometry args={[.04,.99,.93]}/><meshBasicMaterial color={(row+index)%3===0?"#718496":"#f3d69f"}/></mesh>
            </group>))}
        </group>)}
      <Sign text="HINJEWADI" position={[0, 3.46, 6.46]} width={2.5} />
      <Sign text="कटिंग चहा · CHAI" position={[2.28, 2.14, 0]} yaw={-Math.PI / 2} width={2.5} />
      <Sign text="BUS STOP" position={[-3, 2.8, -4.42]} width={1.8} />
    </>
  );
}
