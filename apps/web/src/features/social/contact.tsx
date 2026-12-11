"use client";
import { BlockControl, ReportControl } from "../safety/controls";
import { historyPage, message, peerDetail, relationship } from "@people-of-pune/contracts";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  type InfiniteData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useRef, useState } from "react";
import { memberRequest } from "../identity/member-api";

export type ContactProps = { client: SupabaseClient; viewer: string; peer: string };
export function Contact({ client, viewer, peer }: ContactProps) {
  const cache = useQueryClient();
  const card = useQuery({
    queryKey: ["social", viewer, "peer", peer],
    refetchInterval: 15000,
    queryFn: ({ signal }) => memberRequest(client, viewer, `people/${peer}`, peerDetail, { signal }),
  });
  const update = useMutation({
    mutationFn: (input: { action: string; expectedVersion: number }) =>
      memberRequest(client, viewer, `relationships/${peer}/actions`, relationship, { method: "POST", input }),
    onSettled: () => cache.invalidateQueries({ queryKey: ["social", viewer] }),
  });
  if (card.isError) return <p role="alert">{card.error.message}</p>;
  if (!card.data) return <p role="status">Loading connection…</p>;
  const r = card.data.relationship;
  const choices: [string, string][] =
    r.state === "none"
      ? [["request", "Send connection request"]]
      : r.state === "connected"
        ? [["disconnect", "Disconnect"]]
        : r.requesterId === viewer
          ? [["cancel", "Cancel request"]]
          : [
              ["accept", "Accept request"],
              ["decline", "Decline request"],
            ];
  return (
    <section aria-label={`Connection with ${card.data.profile.displayName}`}>
      <p>
        {r.state === "pending"
          ? r.requesterId === viewer
            ? "Request sent"
            : "Incoming request"
          : r.state === "connected"
            ? "Connected"
            : ""}
      </p>
      {choices.map(([action, label]) => (
        <button
          key={action}
          type="button"
          className="text-button"
          disabled={update.isPending}
          onClick={() => update.mutate({ action, expectedVersion: r.version })}
        >
          {label}
        </button>
      ))}
      <BlockControl client={client} viewer={viewer} peer={peer} />
      <ReportControl client={client} viewer={viewer} peer={peer}/>
      {update.isError && <p role="alert">{update.error.message}</p>}
      {r.conversationId && (
        <Messages key={r.conversationId} client={client} viewer={viewer} thread={r.conversationId} />
      )}
    </section>
  );
}
function Messages({ client, viewer, thread }: { client: SupabaseClient; viewer: string; thread: string }) {
  const path = `conversations/${thread}/messages`;
  const [draft, setDraft] = useState("");
  const retry = useRef<{ text: string; clientMessageId: string } | null>(null);
  const cache = useQueryClient();
  const queryKey = ["social", viewer, "messages", thread];
  const history = useInfiniteQuery({
    queryKey,
    initialPageParam: "",
    queryFn: async ({ pageParam, signal }) => {
      const read = (suffix: string) => memberRequest(client, viewer, path + suffix, historyPage, { signal });
      if (pageParam) return read("?beforeSeq=" + pageParam);
      const latest =
        cache.getQueryData<InfiniteData<ReturnType<typeof historyPage.parse>>>(queryKey)?.pages[0];
      let after = latest?.items.at(-1)?.seq;
      if (!latest || !after) return read("");
      const items = [...latest.items];
      for (;;) {
        const next = await read("?limit=50&afterSeq=" + after);
        for (const row of next.items) {
          if (BigInt(row.seq) !== BigInt(after) + 1n)
            throw new Error("Message history changed. Reopen the conversation.");
          items.push(row);
          after = row.seq;
        }
        if (!next.hasMore) return { items, hasMore: latest.hasMore };
      }
    },
    getNextPageParam: (last) => (last.hasMore ? last.items[0]?.seq : undefined),
    refetchInterval: 15000,
  });
  const send = useMutation({
    mutationFn: async () => {
      const text = draft.trim();
      if (retry.current?.text !== text) retry.current = { text, clientMessageId: crypto.randomUUID() };
      return memberRequest(client, viewer, path, message, { method: "POST", input: retry.current });
    },
    onSuccess: async () => {
      retry.current = null;
      setDraft("");
      await history.refetch();
    },
  });
  if (history.isError) return <p role="alert">{history.error.message}</p>;
  return (
    <section aria-label="Private messages">
      <h3>Private messages</h3>
      {history.hasNextPage && (
        <button type="button" disabled={history.isFetching} onClick={() => void history.fetchNextPage()}>
          Earlier messages
        </button>
      )}
      <ol>
        {history.data?.pages
          .slice()
          .reverse()
          .flatMap((p) => p.items)
          .map((m) => (
            <li key={m.id}>
              <strong>{m.senderId === viewer ? "You" : "Them"}</strong> {m.text}
              {m.senderId!==viewer && <ReportControl client={client} viewer={viewer} peer={m.senderId} messageId={m.id}/>}
            </li>
          ))}
      </ol>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!send.isPending && draft.trim()) send.mutate();
        }}
      >
        <label>
          Message
          <textarea
            required
            value={draft}
            disabled={send.isPending}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
        <button
          type="submit"
          disabled={send.isPending || !draft.trim() || Array.from(draft.trim()).length > 2000}
        >
          Send message
        </button>
      </form>
      {send.isError && <p role="alert">{send.error.message}</p>}
    </section>
  );
}
