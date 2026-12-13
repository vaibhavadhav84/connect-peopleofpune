"use client";

import { useFrame } from "@react-three/fiber";
import type { Profile } from "@people-of-pune/contracts";
import { useRef } from "react";
import { LatheGeometry, SphereGeometry, Vector2, type Group } from "three";

// Each outline is revolved once. Shared meshes retain their volume in profile and back views.
function sculpt(outline: [number,number][], depth: number) {
  return new LatheGeometry(outline.map(([y,r])=>new Vector2(r,y)),16).scale(1,1,depth);
}
const head=sculpt([[0,.045],[.028,.082],[.087,.115],[.16,.128],[.22,.118],[.257,.078],[.27,0]],.89);
const jacket=sculpt([[0,.16],[.034,.18],[.13,.155],[.27,.192],[.345,.211],[.376,.165],[.401,.087]],.67);
const sleeve=sculpt([[-.265,.053],[-.19,.062],[-.08,.077],[-.026,.081],[.015,.056],[.035,0]],.96);
const thigh=sculpt([[-.34,.063],[-.245,.075],[-.10,.094],[0,.096]],1.05);
const calf=sculpt([[-.319,.049],[-.23,.053],[-.105,.069],[0,.065]],1.02);
const oval=new SphereGeometry(1,14,10);
const outfits={
  banyan:{cloth:"#267c69",hair:"#241c20",skin:"#aa7051",pants:"#26384b"},
  monsoon:{cloth:"#325a99",hair:"#302328",skin:"#bf896a",pants:"#394452"},
  marigold:{cloth:"#c77b28",hair:"#39252b",skin:"#ad7355",pants:"#473b48"},
};
type XYZ=[number,number,number];
function Form({at,size,color,tilt=0}:{at:XYZ;size:XYZ;color:string;tilt?:number}){
  return <mesh geometry={oval} position={at} scale={size} rotation-z={tilt}><meshStandardMaterial color={color} roughness={.78}/></mesh>;
}
export function Avatar({preset,guest=false}:{preset:Profile["avatarId"];guest?:boolean}){
  const rig=useRef<Group>(null);
  const gait=useRef({x:0,z:0,phase:0,weight:0});
  const outfit=outfits[preset], cloth=guest?"#f2eee3":outfit.cloth, skin=guest?"#b8c5c7":outfit.skin;
  const hair=guest?"#879aa3":outfit.hair, pants=guest?"#8396a8":outfit.pants;
  useFrame(({clock},dt)=>{
    const body=rig.current, pos=body?.parent?.position;
    if(!body||!pos)return;
    const g=gait.current, step=Math.hypot(pos.x-g.x,pos.z-g.z);
    g.x=pos.x;g.z=pos.z;g.phase+=Math.min(.16,step)*8;
    g.weight+=((step>.001?1:0)-g.weight)*Math.min(1,dt*14);
    body.position.y=Math.abs(Math.cos(g.phase))*.022*g.weight+.004*Math.sin(clock.elapsedTime*2);
    for(const joint of body.children){
      const sign=joint.userData.swing;
      if(!sign)continue;
      const stride=Math.sin(g.phase)*sign*g.weight;
      joint.rotation.x=stride*.46;
      if(joint.userData.leg)joint.children[1]!.rotation.x=-Math.max(0,stride)*.62;
    }
  });
  return <group ref={rig}>
    <mesh position={[0,-.834,0]} rotation-x={-Math.PI/2} scale={[.26,.18,1]}><circleGeometry args={[1,24]}/><meshBasicMaterial color="#352a30" transparent opacity={.27} depthWrite={false}/></mesh>
    <mesh geometry={jacket} position-y={-.08}><meshStandardMaterial color={cloth}/></mesh>
    <Form at={[0,.34,0]} size={[.074,.115,.069]} color={skin}/>
    <mesh geometry={head} position-y={.376}><meshStandardMaterial color={skin}/></mesh>
    <Form at={[0,.586,.016]} size={[.135,.099,.12]} color={hair}/>
    {[-1,1].map(s=><group key={s}>
      <Form at={[s*.122,.492,.006]} size={[.026,.039,.019]} color={skin}/>
      <Form at={[s*.048,.515,-.101]} size={[.023,.011,.011]} color="#30232a"/>
      <Form at={[s*.05,.539,-.102]} size={[.029,.008,.012]} tilt={s*.14} color={hair}/>
      <Form at={[s*.11,.55,.013]} size={[.026,.056,.081]} color={hair}/>
    </group>)}
    <Form at={[0,.491,-.111]} size={[.022,.032,.033]} color={skin}/>
    <Form at={[0,.445,-.091]} size={[.031,.006,.009]} color={guest?"#7b8e93":"#865545"}/>
    {[-1,0,1].map(s=><Form key={s} at={[s*.064,.609,-.046]} size={[.055,.081,.078]} tilt={-.52} color={hair}/>)}
    {preset==="marigold" && <Form at={[0,.61,.128]} size={[.088,.09,.086]} color={hair}/>}
    <Form at={[0,.298,.034]} size={[.114,.068,.103]} color={cloth}/>
    {[-1,1].map(s=><group key={s} position={[s*.193,.257,0]} userData={{swing:s}} rotation-z={s*.085}>
      <mesh geometry={sleeve}><meshStandardMaterial color={cloth}/></mesh>
      <group position={[0,-.242,0]} rotation-x={.14}>
        <Form at={[0,-.091,0]} size={[.049,.123,.051]} color={skin}/>
        <Form at={[0,-.215,-.009]} size={[.044,.063,.032]} color={skin}/>
        <Form at={[-s*.031,-.196,-.019]} size={[.017,.033,.018]} color={skin}/>
      </group>
    </group>)}
    {[-1,1].map(s=><group key={s} position={[s*.085,-.092,0]} userData={{swing:-s,leg:true}}>
      <mesh geometry={thigh}><meshStandardMaterial color={pants}/></mesh>
      <group position-y={-.332}>
        <mesh geometry={calf}><meshStandardMaterial color={pants}/></mesh>
        <Form at={[0,-.322,-.036]} size={[.065,.065,.116]} color={guest?"#f5f2e7":"#394249"}/>
        <Form at={[0,-.363,-.04]} size={[.068,.027,.122]} color="#ddd6c3"/>
      </group>
    </group>)}
  </group>;
}
