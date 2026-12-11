"use client";

import { useGLTF } from "@react-three/drei/core/Gltf.js";
import { Canvas, useFrame } from "@react-three/fiber";
import { createWalk, loadPhysics } from "@people-of-pune/world-data/physics";
import { hinjewadi, landmarkAt } from "@people-of-pune/world-data/scene";
import type { Profile } from "@people-of-pune/contracts";
import { Suspense, useEffect, useRef, useState,type RefObject } from "react";
import { type Group, Mesh, Vector3 } from "three";
import { drawWalkMap } from "./walk-map";
import { StreetSigns } from "./street-signs";
import { Cityscape } from "./cityscape";
import { walkControls, type WalkControls } from "./control";

import type { Connection } from "./live";

type WalkProps = { selectPeer?: (id: string) => void; live?: Connection; avatar: Profile["avatarId"]; leave: () => void; failed: () => void };
const colors = { banyan: "#476b4f", monsoon: "#507798", marigold: "#cf863b" };
const movementKeys = new Set(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","KeyQ","KeyE","KeyR","KeyF"]);
function Avatar({ preset }: { preset: Profile["avatarId"] }) {
  const rig=useRef<Group>(null);
  const stride=useRef({x:0,z:0,phase:0});
  useFrame(()=>{
    const group=rig.current,position=group?.parent?.position;
    if(!group || !position)return;
    const gait=stride.current;
    const distance=Math.hypot(position.x-gait.x,position.z-gait.z);
    gait.x=position.x;gait.z=position.z;
    gait.phase+=Math.min(distance,.2)*7;
    const swing=distance>.001?Math.sin(gait.phase)*.46:0;
    for(const joint of group.children)if(joint.userData.swing)joint.rotation.x=swing*joint.userData.swing;
  });
  return <group ref={rig}>
    <mesh position={[0,-.835,0]} rotation={[-Math.PI/2,0,0]} scale={[.4,.31,1]}><circleGeometry args={[1,16]}/><meshBasicMaterial color="#42382c" transparent opacity={.24} depthWrite={false}/></mesh>
    <mesh position={[0,.12,0]}><capsuleGeometry args={[.27,.39,2,8]} /><meshStandardMaterial color={colors[preset]} /></mesh>
    <mesh position={[0,.65,0]}><sphereGeometry args={[.235,10,8]} /><meshStandardMaterial color="#b87a55" /></mesh>
    <mesh position={[0,.75,.025]} scale={[1,.63,1]}><sphereGeometry args={[.245,10,8]} /><meshStandardMaterial color="#352e2a" /></mesh>
    {[-.32,.32].map((x)=><group key={x} userData={{swing:Math.sign(x)}} position={[x,.07,0]} rotation={[0,0,x*.4]}>
      <mesh position={[0,.08,0]}><capsuleGeometry args={[.095,.14,2,8]}/><meshStandardMaterial color={colors[preset]}/></mesh>
      <mesh position={[0,-.1,0]}><capsuleGeometry args={[.075,.18,2,8]}/><meshStandardMaterial color="#b87a55"/></mesh>
    </group>)}
    {[-.14,.14].map((x) => <group key={x} position={[x,-.23,0]} userData={{swing:-Math.sign(x)}}><mesh position={[0,-.26,0]}><capsuleGeometry args={[.115,.42,2,8]} /><meshStandardMaterial color="#34464a" /></mesh><mesh position={[0,-.54,-.045]}><boxGeometry args={[.19,.12,.29]}/><meshStandardMaterial color="#413b32"/></mesh></group>)}
  </group>;
}

type SnapshotPlayers = Connection["frame"]["players"];
function Peer({id,avatar,live,selectPeer}:{selectPeer:WalkProps["selectPeer"];id:string;avatar:Profile["avatarId"];live:Connection}){
  const ref=useRef<Group>(null);
  const [target]=useState(()=>new Vector3());
  const first=useRef(true);
  useFrame((_state,dt)=>{
    const p=live.frame.players.find((entry)=>entry.id===id);
    if(!ref.current || !p)return;
    target.fromArray(p.position);
    ref.current.position.lerp(target,first.current ? 1 : 1-Math.exp(-32*dt));
    ref.current.rotation.y=p.yaw;first.current=false;
  });
  // biome-ignore lint/a11y/noStaticElementInteractions: Three.js mesh picking has a keyboard-accessible walker selector outside the canvas.
  return <group ref={ref} name={`member-${id}`} onClick={(event)=>{event.stopPropagation(); if(event.delta<=5)selectPeer?.(id);}}><Avatar preset={avatar}/></group>;
}

function Street({ selectPeer, rosterChanged, controls, avatar, notify, live, nearby, map }: { selectPeer:WalkProps["selectPeer"]; rosterChanged:(peers:SnapshotPlayers)=>void; map:RefObject<HTMLCanvasElement|null>; live?:Connection; nearby:(place:string)=>void; controls: WalkControls; avatar: WalkProps["avatar"]; notify: (s: string) => void }) {
  const { scene } = useGLTF(hinjewadi.model, false, false);
  const simulation = useRef<ReturnType<typeof createWalk> | null>(null);
  const [peers,setPeers]=useState<SnapshotPlayers>([]);
  const prediction=useRef({tick:-1,inputs:[] as {seq:number;x:number;z:number}[]});
  const previousNearby=useRef("");
  const roster=useRef("");
  const player = useRef<Group>(null);
  const [frame] = useState(() => ({ current: new Vector3(), anchor: new Vector3(),
    boom: new Vector3(), nextMap:0, accumulator: 0, reported: "" }));
  useEffect(() => {
    const walk = createWalk();
    simulation.current = walk;
    frame.current.copy(walk.position());
    return () => { simulation.current = null; walk.dispose(); };
  }, [frame]);
  useEffect(() => () => {
    scene.traverse((node) => {
      if (node instanceof Mesh) {
        node.geometry.dispose();
        for (const material of Array.isArray(node.material) ? node.material : [node.material]) material.dispose();
      }
    });
    useGLTF.clear(hinjewadi.model);
  }, [scene]);
  useFrame(({ camera }, elapsed) => {
    const walk = simulation.current;
    if (!walk || !player.current || document.hidden) return;
    const dt = Math.min(elapsed, .15);
    controls.yaw += (Number(controls.keys.has("KeyQ")) - Number(controls.keys.has("KeyE"))) * dt * 1.6;
    controls.tilt((Number(controls.keys.has("KeyR")) - Number(controls.keys.has("KeyF"))) * dt);
    const wish = controls.movement();
    frame.accumulator += dt;
    const figure = player.current;
    if (wish.x || wish.z) figure.rotation.y = Math.atan2(-wish.x, -wish.z);
    const history=prediction.current;
    const authoritative=live?.frame;
    if(live && authoritative && authoritative.tick!==history.tick){
      history.tick=authoritative.tick;
      const self=authoritative.players.find(p=>p.id===live.self);
      if(self){
        walk.restore(self.position);
        history.inputs=history.inputs.filter(input=>input.seq>authoritative.lastProcessedSeq);
        for(const input of history.inputs)walk.step(input.x,input.z);
        frame.current.copy(walk.position());
      }
    }
    if(frame.accumulator>=hinjewadi.tick){
      frame.accumulator%=hinjewadi.tick;
      const seq=live?.send(wish.x,wish.z,figure.rotation.y);
      if(!live)frame.current.copy(walk.step(wish.x,wish.z));
      if(seq!==undefined && history.inputs.length<20){
        history.inputs.push({seq,x:wish.x,z:wish.z});
        frame.current.copy(walk.step(wish.x,wish.z));
      }
    }
    figure.position.lerp(frame.current,frame.reported && figure.position.distanceToSquared(frame.current)<4 ? Math.min(1,dt*18) : 1);
    const others=live?.frame.players.filter(p=>p.id!==live.self) ?? [];
    const description=others.map(p=>landmarkAt(p.position[0],p.position[2]) ?? "Promenade").join(", ");
    if(previousNearby.current!==description){previousNearby.current=description;nearby(description);}
    const key=others.map(p=>p.id+p.avatarId).join(",");
    if(roster.current!==key){roster.current=key;setPeers(others);rosterChanged(others);}
    frame.anchor.copy(figure.position).y += .48;
    const reach = 3.9 * Math.cos(controls.pitch);
    frame.boom.set(Math.sin(controls.yaw) * reach, 3.9 * Math.sin(controls.pitch), Math.cos(controls.yaw) * reach);
    camera.position.copy(frame.anchor).addScaledVector(frame.boom, walk.cameraFraction(frame.anchor, frame.boom));
    camera.lookAt(frame.anchor);
    if(map.current && performance.now()>=frame.nextMap){drawWalkMap(map.current,figure.position.x,figure.position.z,figure.rotation.y);frame.nextMap=performance.now()+100;}
    const place = landmarkAt(figure.position.x, figure.position.z) ?? "Promenade";
    if (place !== frame.reported) { frame.reported = place; notify(place); }
  });
  return <>
    <color attach="background" args={["#d8e5dd"]}/><fog attach="fog" args={["#d8e5dd",24,82]}/>
    <hemisphereLight args={["#fff7e4","#b6a886",2.2]} /><directionalLight position={[-6,12,8]} intensity={2.1}/>
    <Cityscape/><StreetSigns/>
    {live && peers.map(p=><Peer selectPeer={selectPeer} key={p.id} id={p.id} avatar={p.avatarId} live={live}/>)}
    <primitive object={scene} /><group ref={player}><Avatar preset={avatar}/></group>
  </>;
}

export default function Walk({ selectPeer, avatar, leave, failed, live }: WalkProps) {
  const [controls] = useState(walkControls);
  const [physics, setPhysics] = useState(false);
  const [visible, setVisible] = useState(true);
  const [walkers,setWalkers]=useState<SnapshotPlayers>([]);
  const [nearby,setNearby]=useState("");
  const [place, setPlace] = useState("");
  const map=useRef<HTMLCanvasElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    loadPhysics().then(() => { if (active) setPhysics(true); }).catch(() => { if (active) failed(); });
    const el = stage.current;
    function visibility() { controls.clear(); setVisible(!document.hidden); }
    function clear() { controls.clear(); }
    function lost(event: Event) { event.preventDefault(); failed(); }
    el?.focus();
    window.addEventListener("blur",clear);
    document.addEventListener("visibilitychange",visibility);
    el?.addEventListener("webglcontextlost",lost,true);
    return () => {
      active = false; controls.clear();
      window.removeEventListener("blur",clear); document.removeEventListener("visibilitychange",visibility);
      el?.removeEventListener("webglcontextlost",lost,true);
    };
  }, [controls, failed]);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const stick = useRef<number | null>(null);
  return <section className="walk">
    {/* biome-ignore lint/a11y/noNoninteractiveTabindex: The simulation receives keyboard movement and camera input here. */}
    <div className="walk-stage" ref={stage} tabIndex={0} role="application" aria-label="Hinjewadi walking controls" aria-describedby="walk-help"
      onBlur={() => controls.clear()}
      onKeyDown={(e) => { if (movementKeys.has(e.code)) { e.preventDefault(); controls.keys.add(e.code); } }}
      onKeyUp={(e) => { controls.keys.delete(e.code); }}
      onPointerDown={(e) => {
        if (drag.current || e.button !== 0) return;
        e.currentTarget.focus(); (e.target as Element).setPointerCapture(e.pointerId);
        drag.current = { id:e.pointerId,x:e.clientX,y:e.clientY };
      }}
      onPointerMove={(e) => {
        const last = drag.current;
        if (last?.id !== e.pointerId) return;
        controls.yaw -= (e.clientX-last.x)*.008; controls.tilt((e.clientY-last.y)*.005);
        last.x=e.clientX; last.y=e.clientY;
      }}
      onLostPointerCapture={() => { drag.current=null; }} onPointerCancel={() => { drag.current=null; controls.clear(); }}>
      {physics && <Canvas frameloop={visible ? "always" : "never"} camera={{ fov: 55, near: .04, far: 80 }}
        dpr={matchMedia("(pointer: coarse)").matches ? 1 : [1,1.5]} gl={{ antialias:true, powerPreference:"low-power" }}>
        <Suspense fallback={null}><Street selectPeer={selectPeer} rosterChanged={setWalkers} map={map} nearby={setNearby} live={live} controls={controls} avatar={avatar} notify={setPlace}/></Suspense>
      </Canvas>}
    </div>
    <a className="map-credit" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
    <aside className="walk-map" aria-label="Hinjewadi route map"><canvas ref={map} width={120} height={148} aria-label="Your position between the campus gate, tea stall and transit stop"/><span>Hinjewadi · N ↑</span></aside>
    {!live && <a className="walk-online" href="/hinjewadi#walk-entry">Solo walk · Join members ↗</a>}
    <p className="walk-location" role="status">{place || (physics ? "Loading street…" : "Loading movement controls…")}</p>
    <button className="walk-exit" onClick={leave} type="button">Leave walk</button>
    <fieldset className="walk-stick" aria-label="Touch movement pad"
      onPointerDown={(e) => {
        if (stick.current !== null) return;
        stage.current?.focus(); stick.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId);
        moveStick(e.currentTarget, e.clientX, e.clientY, controls);
      }}
      onPointerMove={(e) => { if (stick.current === e.pointerId) moveStick(e.currentTarget,e.clientX,e.clientY,controls); }}
      onLostPointerCapture={() => { stick.current = null; controls.stickX = controls.stickZ = 0; }}
      onPointerCancel={() => { stick.current = null; controls.clear(); }}>
      <span aria-hidden="true">↑<br/>← · →<br/>↓</span>
    </fieldset>
    {walkers.length > 0 && <label className="walker-picker">Meet a walker
      <select aria-label="Choose a walker" value="" onChange={e=>{if(e.target.value)selectPeer?.(e.target.value);}}>
        <option value="">Select an avatar</option>
        {walkers.map((p,i)=><option key={p.id} value={p.id}>{p.avatarId} walker {i+1}</option>)}
      </select>
    </label>}
    {nearby && <output className="walk-help" aria-label="Other walkers">Other walkers · {nearby}</output>}
    <p className="walk-help" id="walk-help">Walk with WASD, arrow keys or the touch pad. Drag to look, or use Q/E to turn and R/F to tilt.</p>
  </section>;
}

function moveStick(el: HTMLElement, x: number, y: number, controls: WalkControls) {
  const box = el.getBoundingClientRect();
  controls.stickX = Math.max(-1, Math.min(1,(x - box.left - box.width/2)/(box.width*.36)));
  controls.stickZ = Math.max(-1, Math.min(1,(y - box.top - box.height/2)/(box.height*.36)));
}
