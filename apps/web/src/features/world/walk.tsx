"use client";

import { useGLTF } from "@react-three/drei/core/Gltf.js";
import { Canvas, useFrame } from "@react-three/fiber";
import { createWalk, loadPhysics } from "@people-of-pune/world-data/physics";
import { hinjewadi, landmarkAt } from "@people-of-pune/world-data/scene";
import type { Profile } from "@people-of-pune/contracts";
import { Suspense, useEffect, useRef, useState,type RefObject } from "react";
import { type Group, Mesh, Vector3 } from "three";
import { drawWalkMap } from "./walk-map";
import { previewResidents } from "./preview-residents";
import { ResidentLabel } from "./resident-label";
import { Avatar } from "./avatar";
import { StreetSigns } from "./street-signs";
import { Cityscape } from "./cityscape";
import { walkControls, type WalkControls } from "./control";

import type { Connection } from "./live";

type WalkProps = { openLogin?:()=>void; selectPeer?: (id: string) => void; live?: Connection; avatar: Profile["avatarId"]; leave: () => void; failed: () => void };
const movementKeys = new Set(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","KeyQ","KeyX","KeyR","KeyF"]);
function FocusRing(){
  return <mesh position={[0,-.82,0]} rotation={[-Math.PI/2,0,0]}><ringGeometry args={[.46,.52,48]}/><meshBasicMaterial color="#ffbf42"/></mesh>;
}

type SnapshotPlayers = Connection["frame"]["players"];
function Peer({focused,id,avatar,live,selectPeer}:{focused:boolean;selectPeer:WalkProps["selectPeer"];id:string;avatar:Profile["avatarId"];live:Connection}){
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
  return <group ref={ref} name={`member-${id}`} onClick={(event)=>{event.stopPropagation(); if(event.delta<=5)selectPeer?.(id);}}><Avatar preset={avatar}/><ResidentLabel name={avatar+" walker"}/>{focused && <FocusRing/>}</group>;
}

function Street({ focusChanged, selectPeer, rosterChanged, controls, avatar, notify, live, nearby, map }: { focusChanged:(id:string|null)=>void; selectPeer:WalkProps["selectPeer"]; rosterChanged:(peers:SnapshotPlayers)=>void; map:RefObject<HTMLCanvasElement|null>; live?:Connection; nearby:(place:string)=>void; controls: WalkControls; avatar: WalkProps["avatar"]; notify: (s: string) => void }) {
  const { scene } = useGLTF(hinjewadi.model, false, false);
  const simulation = useRef<ReturnType<typeof createWalk> | null>(null);
  const [peers,setPeers]=useState<SnapshotPlayers>([]);
  const prediction=useRef({tick:-1,inputs:[] as {seq:number;x:number;z:number}[]});
  const [focused,setFocused]=useState<string|null>(null);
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
    controls.yaw += (Number(controls.keys.has("KeyQ")) - Number(controls.keys.has("KeyX"))) * dt * 1.6;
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
    let closest:string|null=null;
    let range=3;
    for(const person of live ? others : previewResidents){
      const dx=person.position[0]-figure.position.x, dz=person.position[2]-figure.position.z;
      const distance=Math.hypot(dx,dz);
      const facing=-Math.sin(figure.rotation.y)*dx-Math.cos(figure.rotation.y)*dz;
      if(distance<range && (distance<.35 || facing>=distance*.6)){closest=person.id;range=distance;}
    }
    if(closest!==focused){setFocused(closest);focusChanged(closest);}
    const description=others.map(p=>landmarkAt(p.position[0],p.position[2]) ?? "Promenade").join(", ");
    if(previousNearby.current!==description){previousNearby.current=description;nearby(description);}
    const key=others.map(p=>p.id+p.avatarId).join(",");
    if(roster.current!==key){roster.current=key;setPeers(others);rosterChanged(others);}
    frame.anchor.copy(figure.position).y += .48;
    // Frame the encounter over the shoulder while using the physics-tested camera boom.

    const reach = 3.9 * Math.cos(controls.pitch);
    frame.boom.set(Math.sin(controls.yaw) * reach + .82*Math.cos(controls.yaw), 3.9 * Math.sin(controls.pitch), Math.cos(controls.yaw) * reach - .82*Math.sin(controls.yaw));
    camera.position.copy(frame.anchor).addScaledVector(frame.boom, walk.cameraFraction(frame.anchor, frame.boom));
    camera.lookAt(frame.anchor);
    if(map.current && performance.now()>=frame.nextMap){drawWalkMap(map.current,figure.position.x,figure.position.z,figure.rotation.y);frame.nextMap=performance.now()+100;}
    const place = landmarkAt(figure.position.x, figure.position.z) ?? "Promenade";
    if (place !== frame.reported) { frame.reported = place; notify(place); }
  });
  return <>
    <color attach="background" args={["#232e45"]}/><fog attach="fog" args={["#232e45",24,82]}/>
    <hemisphereLight args={["#d8e5ff","#b89278",1.65]} /><directionalLight position={[-6,12,8]} color="#ffdaae" intensity={2.15}/>
    <Cityscape/><StreetSigns/>
    <directionalLight position={[7,6,-9]} color="#aecaff" intensity={1.2}/>
    {!live && previewResidents.map(person=><group key={person.id} position={person.position} rotation={[0,person.yaw,0]}><Avatar preset={person.avatarId}/><ResidentLabel name={person.name} {...(focused===person.id ? {detail:person.headline} : {})}/>{focused===person.id && <FocusRing/>}</group>)}
    {live && peers.map(p=><Peer focused={focused===p.id} selectPeer={selectPeer} key={p.id} id={p.id} avatar={p.avatarId} live={live}/>)}
    <primitive object={scene} /><group ref={player}><Avatar preset={avatar} guest={!live}/></group>
  </>;
}

export default function Walk({ openLogin, selectPeer, avatar, leave, failed, live }: WalkProps) {
  const [controls] = useState(walkControls);
  const [largeMap,setLargeMap]=useState(false);
  const [physics, setPhysics] = useState(false);
  const [visible, setVisible] = useState(true);
  const [walkers,setWalkers]=useState<SnapshotPlayers>([]);
  const [nearby,setNearby]=useState("");
  const [place, setPlace] = useState("");
  const [focus,setFocus]=useState<string|null>(null);
  const [preview,setPreview]=useState<(typeof previewResidents)[number]>();
  const previewDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(preview)previewDialog.current?.showModal();},[preview]);
  function openFocused(){
    if(!focus)return;
    controls.clear();
    if(live){if(live.frame.players.some(p=>p.id===focus))selectPeer?.(focus);}
    else setPreview(previewResidents.find(person=>person.id===focus));
  }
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
      onKeyDown={(e) => { if(e.ctrlKey || e.metaKey || e.altKey)return;
        if(e.code==="KeyM" && !e.repeat){e.preventDefault();setLargeMap(value=>!value);}
        else if(e.code==="KeyL" && !live && !e.repeat){e.preventDefault();controls.clear();openLogin?.();}
        else if(e.code==="KeyE" && !e.repeat){e.preventDefault();openFocused();} else if (movementKeys.has(e.code)) { e.preventDefault(); controls.keys.add(e.code); } }}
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
        <Suspense fallback={null}><Street focusChanged={setFocus} selectPeer={selectPeer} rosterChanged={setWalkers} map={map} nearby={setNearby} live={live} controls={controls} avatar={avatar} notify={setPlace}/></Suspense>
      </Canvas>}
    </div>
    <a className="map-credit" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
    <aside className={largeMap ? "walk-map expanded" : "walk-map"} aria-label="Hinjewadi route map"><canvas ref={map} width={120} height={148} aria-label="Your position between the campus gate, tea stall and transit stop"/><button type="button" aria-expanded={largeMap} onClick={()=>setLargeMap(value=>!value)}>{largeMap ? "Shrink map" : "Map"} · M</button></aside>
    {!live && <aside className="guest-status"><span>Exploring solo</span><button type="button" onClick={openLogin}>Log in <kbd>L</kbd></button></aside>}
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
    {focus && <button className="walk-interact" type="button" onClick={openFocused}><kbd>E</kbd> View profile</button>}
    {preview && <dialog ref={previewDialog} className="walker-card" aria-label="Preview resident profile" onClose={()=>{setPreview(undefined);stage.current?.focus();}}>
      <small>Hinjewadi · Preview resident</small><h2>{preview.name}</h2><p>{preview.headline}</p><h3>Looking for</h3><p>{preview.interest}</p>
      <a href="/hinjewadi#walk-entry">Join the member walk ↗</a><button type="button" onClick={()=>previewDialog.current?.close()}>Back to walk</button>
    </dialog>}
    {nearby && <output className="walk-help" aria-label="Other walkers">Other walkers · {nearby}</output>}
    <p className="walk-help" id="walk-help">Walk with WASD, arrow keys or the touch pad. Drag to look, or use Q/X to turn and R/F to tilt. Face a nearby walker and press E.</p>
  </section>;
}

function moveStick(el: HTMLElement, x: number, y: number, controls: WalkControls) {
  const box = el.getBoundingClientRect();
  controls.stickX = Math.max(-1, Math.min(1,(x - box.left - box.width/2)/(box.width*.36)));
  controls.stickZ = Math.max(-1, Math.min(1,(y - box.top - box.height/2)/(box.height*.36)));
}
