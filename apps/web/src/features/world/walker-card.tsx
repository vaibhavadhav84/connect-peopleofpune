"use client";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { Contact } from "../social/contact";
import { peerDetail, type Profile } from "@people-of-pune/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { memberRequest } from "../identity/member-api";

export function WalkerCard({ client, peer, viewer, close }: {
  client: SupabaseClient; peer: string; viewer: string; close: () => void;
}) {
  const [cache]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:false}}}));
  const dialog = useRef<HTMLDialogElement>(null);
  const [card, setCard] = useState<Pick<Profile,"id"|"displayName"|"headline"|"avatarId">>();
  const [error, setError] = useState("");
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    const abort = new AbortController();
    memberRequest(client, viewer, `people/${peer}`, peerDetail, {signal: abort.signal})
      .then(result => { if (!abort.signal.aborted) setCard(result.profile); })
      .catch(() => { if (!abort.signal.aborted) setError("This profile is unavailable."); });
    return () => { abort.abort(); element?.close(); };
  }, [client, viewer, peer]);
  return <dialog className="walker-card" ref={dialog} aria-label="Walker profile" onCancel={e=>{e.preventDefault();close();}}>
    {card ? <><Image src={`/avatars/${card.avatarId}.png`} width={96} height={96} alt="" />
      <h2>{card.displayName}</h2>{card.headline && <p>{card.headline}</p>}<QueryClientProvider client={cache}><Contact client={client} peer={peer} viewer={viewer}/></QueryClientProvider></> :
      <p role="status">{error || "Loading profile…"}</p>}
    <button type="button" className="text-button" onClick={close}>Back to walk</button>
  </dialog>;
}
