"use client";
import { Canvas, useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei/core/Gltf.js";
import { hinjewadi } from "@people-of-pune/world-data/scene";
import { Suspense, useEffect, useRef, type RefObject } from "react";
import { StreetSigns } from "./street-signs";
import { Cityscape } from "./cityscape";

function Aerial({ angle, ready, orbit }: { orbit:boolean; angle: RefObject<number>; ready: () => void }) {
  const { scene } = useGLTF(hinjewadi.model, false, false);
  const current = useRef(angle.current);
  useEffect(() => {
    ready();
  }, [ready]);
  useFrame(({ camera }, dt) => {
    if (orbit) angle.current += dt * 0.022;
    current.current += (angle.current - current.current) * Math.min(1, dt * 6);
    const a = current.current;
    camera.position.set(32 * Math.sin(a), 15, 32 * Math.cos(a));
    camera.lookAt(0, 2.2, -4);
  });
  return (
    <>
      <color attach="background" args={["#c6d7db"]} />
      <fog attach="fog" args={["#e8d9b8", 32, 150]} />
      <hemisphereLight args={["#fff2de", "#b8a995", 1.72]} />
      <directionalLight position={[-23, 32, 16]} intensity={2.8} />
      <Cityscape />
      <StreetSigns />
      <primitive object={scene} />
    </>
  );
}
export default function CityView({
  angle,
  ready,
  paused, orbit,
}: {
  angle: RefObject<number>;
  ready: () => void;
  paused: boolean; orbit:boolean;
}) {
  return (
    <Canvas
      camera={{ fov: 52, near: 0.1, far: 290 }}
      dpr={[1, 1.25]}
      frameloop={paused ? "never" : "always"}
      gl={{ antialias: true }}
    >
      <Suspense fallback={null}>
        <Aerial orbit={orbit} angle={angle} ready={ready} />
      </Suspense>
    </Canvas>
  );
}
