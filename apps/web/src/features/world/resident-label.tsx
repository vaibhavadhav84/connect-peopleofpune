"use client";

import { useEffect, useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";

export function ResidentLabel({name, detail}:{name:string; detail?:string}){
  const texture=useMemo(()=>{
    const canvas=document.createElement("canvas");
    canvas.width=640;
    canvas.height=detail ? 160 : 88;
    const ctx=canvas.getContext("2d")!;
    ctx.fillStyle="#143938";
    ctx.beginPath();
    ctx.roundRect(8,8,624,canvas.height-28,22);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(303,canvas.height-22);
    ctx.lineTo(320,canvas.height-3);
    ctx.lineTo(337,canvas.height-22);
    ctx.fill();
    ctx.fillStyle="#fff4df";
    ctx.textAlign="center";
    ctx.font="bold 44px system-ui";
    ctx.fillText(name,320,56,570);
    if(detail){
      ctx.fillStyle="#f2c987";
      ctx.font="34px system-ui";
      ctx.fillText(detail,320,112,576);
    }
    const map=new CanvasTexture(canvas);
    map.colorSpace=SRGBColorSpace;
    return map;
  },[name,detail]);
  useEffect(()=>()=>texture.dispose(),[texture]);
  return <sprite position={[0,1.04,0]} scale={[1.66,1.66*texture.image.height/640,1]}>
    <spriteMaterial map={texture} transparent depthWrite={false} toneMapped={false}/>
  </sprite>;
}
