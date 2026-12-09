"use client";

import { useGLTF } from "@react-three/drei/core/Gltf.js";
import { Canvas, useFrame } from "@react-three/fiber";
import { createWalk, loadPhysics } from "@people-of-pune/world-data/physics";
import { hinjewadi, landmarkAt } from "@people-of-pune/world-data/scene";
import type { Profile } from "@people-of-pune/contracts";
import { Suspense, useEffect, useRef, useState } from "react";
import { type Group, Mesh, Vector3 } from "three";
import { walkControls, type WalkControls } from "./control";

import type { Connection } from "./live";

type WalkProps = { live: Connection; avatar: Profile["avatarId"]; leave: () => void; failed: () => void };
const colors = { banyan: "#476b4f", monsoon: "#507798", marigold: "#cf863b" };
const movementKeys = new Set(["KeyW","KeyA","KeyS","KeyD","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","KeyQ","KeyE","KeyR","KeyF"]);
function Avatar({ preset }: { preset: Profile["avatarId"] }) {
  return <>
    <mesh position={[0,.12,0]}><capsuleGeometry args={[.27,.39,2,8]} /><meshStandardMaterial color={colors[preset]} /></mesh>
    <mesh position={[0,.65,0]}><sphereGeometry args={[.235,10,8]} /><meshStandardMaterial color="#b87a55" /></mesh>
    <mesh position={[0,.75,.025]} scale={[1,.63,1]}><sphereGeometry args={[.245,10,8]} /><meshStandardMaterial color="#352e2a" /></mesh>
    {[-.14,.14].map((x) => <mesh key={x} position={[x,-.49,0]}><capsuleGeometry args={[.115,.42,2,8]} /><meshStandardMaterial color="#34464a" /></mesh>)}
  </>;
}

type SnapshotPlayers = Connection["frame"]["players"];
function Peer({id,avatar,live}:{id:string;avatar:Profile["avatarId"];live:Connection}){
  const ref=useRef<Group>(null);
  const [target]=useState(()=>new Vector3());
  const first=useRef(true);
  useFrame((_state,dt)=>{
    const p=live.frame.players.find((entry)=>entry.id===id);
    if(!ref.current || !p)return;
    target.fromArray(p.position);
    ref.current.position.lerp(target,first.current ? 1 : Math.min(1,dt*12));
    ref.current.rotation.y=p.yaw;first.current=false;
  });
  return <group ref={ref}><Avatar preset={avatar}/></group>;
}

function Street({ controls, avatar, notify, live, nearby }: { live:Connection; nearby:(place:string)=>void; controls: WalkControls; avatar: WalkProps["avatar"]; notify: (s: string) => void }) {
  const { scene } = useGLTF(hinjewadi.model, false, false);
  const simulation = useRef<ReturnType<typeof createWalk> | null>(null);
  const [peers,setPeers]=useState<SnapshotPlayers>([]);
  const prediction=useRef({tick:-1,inputs:[] as {seq:number;x:number;z:number}[]});
  const previousNearby=useRef("");
  const roster=useRef("");
  const player = useRef<Group>(null);
  const [frame] = useState(() => ({ current: new Vector3(), anchor: new Vector3(),
    boom: new Vector3(), accumulator: 0, reported: "" }));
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
    const authoritative=live.frame;
    if(authoritative.tick!==history.tick){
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
      const seq=live.send(wish.x,wish.z,figure.rotation.y);
      if(seq!==undefined && history.inputs.length<20){
        history.inputs.push({seq,x:wish.x,z:wish.z});
        frame.current.copy(walk.step(wish.x,wish.z));
      }
    }
    figure.position.lerp(frame.current,frame.reported && figure.position.distanceToSquared(frame.current)<4 ? Math.min(1,dt*18) : 1);
    const others=live.frame.players.filter(p=>p.id!==live.self);
    const description=others.map(p=>landmarkAt(p.position[0],p.position[2]) ?? "Promenade").join(", ");
    if(previousNearby.current!==description){previousNearby.current=description;nearby(description);}
    const key=others.map(p=>p.id+p.avatarId).join(",");
    if(roster.current!==key){roster.current=key;setPeers(others);}
    frame.anchor.copy(figure.position).y += .48;
    const reach = 3.9 * Math.cos(controls.pitch);
    frame.boom.set(Math.sin(controls.yaw) * reach, 3.9 * Math.sin(controls.pitch), Math.cos(controls.yaw) * reach);
    camera.position.copy(frame.anchor).addScaledVector(frame.boom, walk.cameraFraction(frame.anchor, frame.boom));
    camera.lookAt(frame.anchor);
    const place = landmarkAt(figure.position.x, figure.position.z) ?? "Promenade";
    if (place !== frame.reported) { frame.reported = place; notify(place); }
  });
  return <>
    <color attach="background" args={["#d8e5dd"]}/><fog attach="fog" args={["#d8e5dd",20,48]}/>
    <hemisphereLight args={["#fff7e4","#b6a886",2.2]} /><directionalLight position={[-6,12,8]} intensity={2.1}/>
    {peers.map(p=><Peer key={p.id} id={p.id} avatar={p.avatarId} live={live}/>)}
    <primitive object={scene} /><group ref={player}><Avatar preset={avatar}/></group>
  </>;
}

export default function Walk({ avatar, leave, failed, live }: WalkProps) {
  const [controls] = useState(walkControls);
  const [physics, setPhysics] = useState(false);
  const [visible, setVisible] = useState(true);
  const [nearby,setNearby]=useState("");
  const [place, setPlace] = useState("");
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
        e.currentTarget.focus(); e.currentTarget.setPointerCapture(e.pointerId);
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
        <Suspense fallback={null}><Street nearby={setNearby} live={live} controls={controls} avatar={avatar} notify={setPlace}/></Suspense>
      </Canvas>}
    </div>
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
    {nearby && <output className="walk-help" aria-label="Other walkers">Other walkers · {nearby}</output>}
    <p className="walk-help" id="walk-help">Walk with WASD, arrow keys or the touch pad. Drag to look, or use Q/E to turn and R/F to tilt.</p>
  </section>;
}

function moveStick(el: HTMLElement, x: number, y: number, controls: WalkControls) {
  const box = el.getBoundingClientRect();
  controls.stickX = Math.max(-1, Math.min(1,(x - box.left - box.width/2)/(box.width*.36)));
  controls.stickZ = Math.max(-1, Math.min(1,(y - box.top - box.height/2)/(box.height*.36)));
}
