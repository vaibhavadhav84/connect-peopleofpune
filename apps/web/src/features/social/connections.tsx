"use client";
import { peerDetail, relationshipPage } from "@people-of-pune/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect } from "react";
import { io } from "socket.io-client";
import { memberRequest } from "../identity/member-api";
import { Contact, type ContactProps } from "./contact";

type Props = Omit<ContactProps, "peer"> & { origin: string };
export function useSocialUpdates(client:Props["client"],viewer:string,origin:string,enabled:boolean){
  const cache=useQueryClient();
  useEffect(() => {
    if(!enabled)return;
    const refresh = () => {
      void cache.invalidateQueries({ queryKey: ["social", viewer] });
      void cache.invalidateQueries({queryKey:["people",viewer]});
    };
    const socket = io(new URL("/v1", origin || location.origin).href, {
      transports: ["websocket"],
      auth: async (done) => {
        const { data } = await client.auth.getSession();
        done({
          protocolVersion: 1,
          accessToken: data.session?.user.id === viewer ? data.session.access_token : "",
        });
      },
    });
    const inbox = () => {
      void cache.invalidateQueries({ queryKey: ["social", viewer, "messages"] });
    };
    socket.on("social.changed", refresh).on("inbox.changed", inbox).on("connect", refresh);
    let active = true;
    socket.on("session.ended", async ({ reason }) => {
      refresh();
      void cache.invalidateQueries({queryKey:["me",viewer]});
      if (reason === "expired") {
        const { data } = await client.auth.refreshSession();
        if (active && data.session?.user.id === viewer) socket.connect();
      }
    });
    return () => {
      active = false;
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [cache, client, viewer, origin,enabled]);
}
export function Connections({ client, viewer, origin }: Props) {
  const [cursor, setCursor] = useState("");
  const [peer, select] = useState("");
  const list = useQuery({
    queryKey: ["social", viewer, "relationships", cursor],
    refetchInterval: 15000,
    queryFn: ({ signal }) =>
      memberRequest(
        client,
        viewer,
        `relationships?limit=8&cursor=${cursor}`.replace(/&cursor=$/, ""),
        relationshipPage,
        { signal },
      ),
  });
  return (
    <section aria-label="Connections">
      <h2>Connections</h2>
      {list.isError ? (
        <p role="alert">{list.error.message}</p>
      ) : list.data?.items.length === 0 ? (
        <p>No connections or requests on this page.</p>
      ) : (
        list.data?.items.map((r) => (
          <ContactLink
            key={r.peerId}
            client={client}
            viewer={viewer}
            peer={r.peerId}
            select={select}
            label={r.state === "pending" ? (r.requesterId === viewer ? "Sent" : "Received") : "Connected"}
          />
        ))
      )}
      {list.data?.nextCursor && (
        <button type="button" onClick={() => setCursor(list.data.nextCursor!)}>
          Next connections
        </button>
      )}
      {cursor && (
        <button type="button" onClick={() => setCursor("")}>
          First connections
        </button>
      )}
      {peer && <Contact key={peer} client={client} viewer={viewer} peer={peer} />}
    </section>
  );
}
function ContactLink({
  client,
  viewer,
  peer,
  label,
  select,
}: ContactProps & { label: string; select: (id: string) => void }) {
  const card = useQuery({
    queryKey: ["social", viewer, "peer", peer],
    queryFn: ({ signal }) => memberRequest(client, viewer, `people/${peer}`, peerDetail, { signal }),
  });
  return card.data && !card.isError ? (
    <button type="button" onClick={() => select(peer)}>
      {card.data.profile.displayName} · {label}
    </button>
  ) : null;
}
