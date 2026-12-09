"use client";

import { me, type Profile } from "@people-of-pune/contracts";
import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { memberClient } from "../identity/session";
import { memberRequest } from "../identity/member-api";

const Walk = lazy(() => import("./live"));

class RenderBoundary extends Component<{ children: ReactNode; failed: () => void }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  componentDidCatch() { this.props.failed(); }
  render() { return this.state.error ? null : this.props.children; }
}

export function WorldEntry({ project, origin }: { origin: string; project: { url: string; key: string } | null }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState("");
  const enterButton = useRef<HTMLButtonElement>(null);
  const subject = useRef<string | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    if (!project) return;
    const { data } = memberClient(project.url, project.key).auth.onAuthStateChange((_event, session) => {
      if (subject.current && session?.user.id !== subject.current) {
        request.current?.abort();
        subject.current = null;
        setProfile(null); setChecking(false); setNotice("Sign in to continue your walk.");
      }
    });
    return () => { request.current?.abort(); data.subscription.unsubscribe(); };
  }, [project]);
  const leave = useCallback(() => {
    setProfile(null); setNotice(""); requestAnimationFrame(() => enterButton.current?.focus());
  }, []);
  const failed = useCallback(() => {
    leave(); setNotice("The 3D view is unavailable. Explore the landmark guide below or try entering again.");
  }, [leave]);

  async function enter() {
    if (!project || checking) return;
    setChecking(true); setNotice("");
    const attempt = new AbortController();
    request.current = attempt;
    try {
      const client = memberClient(project.url, project.key);
      const { data } = await client.auth.getSession();
      if (!data.session) { setNotice("Sign in and complete your profile to enter the walk."); return; }
      subject.current = data.session.user.id;
      const account = await memberRequest(client, subject.current, "me", me, { signal: attempt.signal });
      if (attempt.signal.aborted) return;
      if (!account.profile) { setNotice("Complete your member profile to enter the walk."); return; }
      const probe = document.createElement("canvas").getContext("webgl2");
      if (!probe) { failed(); return; }
      probe.getExtension("WEBGL_lose_context")?.loseContext();
      setProfile(account.profile);
    } catch {
      if (!attempt.signal.aborted) setNotice("Your member profile could not be verified. Open your account or try again.");
    } finally {
      if (!attempt.signal.aborted) setChecking(false);
    }
  }
  if (profile && project) return <RenderBoundary failed={failed}><Suspense fallback={<p role="status">Loading the 3D engine…</p>}>
    <Walk profile={profile} project={project} origin={origin} leave={leave} failed={failed}/>
  </Suspense></RenderBoundary>;
  return <div className="world-entry">
    {project ? <button ref={enterButton} className="primary" onClick={enter} disabled={checking} type="button">
      {checking ? "Checking profile…" : "Enter 3D walk"}
    </button> : <p>Member sign-in is unavailable on this installation. The landmark guide is open below.</p>}
    <a href="/account">Member account</a>
    {notice && <p role="status">{notice}</p>}
  </div>;
}
