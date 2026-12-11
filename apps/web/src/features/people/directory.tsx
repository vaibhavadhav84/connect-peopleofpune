"use client";

import { Contact } from "../social/contact";
import { directoryPage } from "@people-of-pune/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import Image from "next/image";
import { useState } from "react";
import { memberRequest } from "../identity/member-api";

export function Directory({ client, userId }: { client: SupabaseClient; userId: string }) {
  const [selected,select]=useState("");
  const [draft, setDraft] = useState("");
  const [q, setQuery] = useState("");
  const [cursor, setCursor] = useState("");
  const results = useQuery({
    queryKey: ["people", userId, q, cursor],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ q });
      if (cursor) params.set("cursor", cursor);
      return memberRequest(client, userId, `people?${params}`, directoryPage, { signal });
    },
  });
  return <section aria-label="People directory">
    <h2>People directory</h2>
    <form onSubmit={(event) => {
      event.preventDefault();
      if (q === draft.trim() && !cursor) void results.refetch();
      setQuery(draft.trim());
      setCursor("");
    }}>
      <label>Search by name or headline<input value={draft} onChange={(e) => setDraft(e.target.value)} /></label>
      <button type="submit" className="primary">Search people</button>
    </form>
    {results.isError ? <p role="alert">{results.error.message}</p> : results.isPending ? <p role="status">Finding people…</p> :
      <>
        {results.data.items.length === 0 && <p>No matching members.</p>}
        {results.data.items.map((card) => <details key={card.id} onToggle={e=>{if(e.currentTarget.open)select(card.id);else select(prev=>prev===card.id?"":prev);}}>
          <summary>{card.displayName}</summary>
          <Image src={`/avatars/${card.avatarId}.png`} width={64} height={64} alt={card.avatarId + " avatar"} />
          {card.headline && <p>{card.headline}</p>}
          {selected===card.id && <Contact peer={card.id} viewer={userId} client={client}/>}
        </details>)}
        {results.data.nextCursor && <button type="button" onClick={() => setCursor(results.data.nextCursor ?? "")}>Next page</button>}
      </>}
    {cursor && <button type="button" onClick={() => setCursor("")}>First page</button>}
  </section>;
}
