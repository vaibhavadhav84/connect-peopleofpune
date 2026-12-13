"use client";
import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import type { CityProject } from "../identity/city-login";
const CityLogin = lazy(async()=>({default:(await import("../identity/city-login")).CityLogin}));
const Walk = lazy(() => import("./walk"));
const View = lazy(() => import("./city-view"));
class Fallback extends Component<{ children: ReactNode; onFailure: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
export function CityCover({project}:{project:CityProject}) {
  const [login,setLogin]=useState(false);
  const panel=login && <Suspense fallback={null}><CityLogin project={project} close={()=>setLogin(false)}/></Suspense>;
  const angle = useRef(0.51),
    drag = useRef<number | null>(null);
  const [enabled, setEnabled] = useState(false),
    [ready, setReady] = useState(false),
    [paused, setPaused] = useState(false);
  const [walking, setWalking] = useState(false),
    [notice, setNotice] = useState("");
  const enter = useRef<HTMLButtonElement>(null);
  const leave = useCallback(() => {
    setWalking(false);
    requestAnimationFrame(() => enter.current?.focus());
  }, []);
  const walkFailed = useCallback(() => {
    leave();
    setNotice("The 3D walk is unavailable. Open the landmark guide to explore the route.");
  }, [leave]);
  const [orbit,setOrbit]=useState(false);
  useEffect(()=>{setOrbit(!window.matchMedia("(prefers-reduced-motion: reduce)").matches);},[]);
  const loaded = useCallback(() => setReady(true), []);
  const failure = useCallback(() => {
    setEnabled(false);
    setReady(false);
  }, []);
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (walking) return;
    const probe = document.createElement("canvas").getContext("webgl2");
    if (!probe) return;
    probe.getExtension("WEBGL_lose_context")?.loseContext();
    setEnabled(true);
    setPaused(false);
    const el = host.current;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setPaused(!entry.isIntersecting || document.hidden);
    });
    if (el) observer.observe(el);
    const visibility = () => setPaused(document.hidden || !el || el.getBoundingClientRect().bottom < 0);
    el?.addEventListener("webglcontextlost", failure, true);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      observer.disconnect();
      el?.removeEventListener("webglcontextlost", failure, true);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [failure, walking]);
  if (walking)
    return (
      <Fallback onFailure={walkFailed}>
        <Suspense
          fallback={
            <p className="city-loading" role="status">
              Opening Hinjewadi…
            </p>
          }
        >
          {panel}<Walk openLogin={()=>setLogin(true)} avatar="banyan" leave={leave} failed={walkFailed} />
        </Suspense>
      </Fallback>
    );
  return (
    <section className="city-cover">{panel}
      <div
        className="city-art"
        ref={host}
        aria-hidden="true"
        onPointerDown={(e) => {
          drag.current = e.clientX;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current !== null) {
            angle.current -= (e.clientX - drag.current) * 0.006;
            drag.current = e.clientX;
          }
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
      >
        {enabled && (
          <Fallback onFailure={failure}>
            <Suspense fallback={null}>
              <View orbit={orbit} angle={angle} ready={loaded} paused={paused} />
            </Suspense>
          </Fallback>
        )}
      </div>
      <a className="map-credit" href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>
      <nav className="city-nav" aria-label="City navigation">
        <a className="city-brand" href="/">
          People of Pune
        </a>
        <button className="city-login-trigger" type="button" onClick={()=>setLogin(true)}>Log in</button>
      </nav>
      <div className="city-title">
        <p>People of</p>
        <h1 aria-label="People of Pune">Pune</h1>
        <p className="city-intro">Walk Hinjewadi. Meet the people who build, design and work in Pune.</p>
        <div className="city-actions">
          <button
            ref={enter}
            type="button"
            className="city-enter"
            onClick={() => {
              if (!enabled) {
                walkFailed();
                return;
              }
              setWalking(true);
            }}
          >
            Walk the city <span aria-hidden="true">→</span>
          </button>
          <a className="city-guide-link" href="/hinjewadi">
            Multiplayer &amp; guide ↗
          </a>
        </div>
        {notice && <p role="status">{notice}</p>}
      </div>
      {ready && (
        <div className="city-camera">
          <button
            type="button"
            aria-label="Rotate view left"
            onClick={() => {
              angle.current -= 0.48;
            }}
          >
            ←
          </button>
          <button type="button" onClick={()=>setOrbit(!orbit)} aria-label={orbit?"Pause aerial tour":"Play aerial tour"}>{orbit?"Pause tour":"Play tour"}</button>
          <button
            type="button"
            aria-label="Rotate view right"
            onClick={() => {
              angle.current += 0.48;
            }}
          >
            →
          </button>
        </div>
      )}
    </section>
  );
}
