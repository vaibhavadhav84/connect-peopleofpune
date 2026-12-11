"use client";
import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { snapshot, type Profile, type Snapshot } from "@people-of-pune/contracts";
import { hinjewadi } from "@people-of-pune/world-data/scene";
import { memberClient } from "../identity/session";
import { WalkerCard } from "./walker-card";
import Walk from "./walk";

export type Connection = {
  frame: Snapshot;
  self: string;
  send: (x: number, z: number, yaw: number) => number | undefined;
};
export default function LiveWalk({
  profile,
  project,
  origin,
  leave,
  failed,
}: {
  profile: Profile;
  project: { url: string; key: string };
  origin: string;
  leave: () => void;
  failed: () => void;
}) {
  const [live, setLive] = useState<Connection | null>(null);
  const [peer,setPeer] = useState<string | null>(null);
  const [message, setMessage] = useState("Joining Hinjewadi…");
  const current = useRef<Connection | null>(null);
  useEffect(() => {
    let active = true;
    const client = memberClient(project.url, project.key);
    const socket = io(new URL("/v1", origin || location.origin).href, {
      autoConnect: false,
      transports: ["websocket"],
      reconnectionDelay: 500,
      reconnectionDelayMax: 15000,
      auth: async (done) => {
        const { data } = await client.auth.getSession();
        if (active)
          done({
            protocolVersion: 1,
            accessToken: data.session?.user.id === profile.id ? data.session.access_token : "",
          });
      },
    });
    function clear(text: string) {
      current.current = null;
      setLive(null);
      setPeer(null);
      setMessage(text);
    }
    socket.on("connect", async () => {
      const transport = socket.id;
      try {
        const reply = await socket
          .timeout(3000)
          .emitWithAck("world.join", { worldId: "hinjewadi", sceneRevision: hinjewadi.revision });
        if (!active || socket.id !== transport) return;
        if (!reply?.ok) {
          clear(
            reply?.error?.code === "ROOM_FULL"
              ? "Hinjewadi is full. Leave and try again shortly."
              : "Entry declined. Leave and retry with a current profile and scene.",
          );
          socket.disconnect();
          return;
        }
        const frame = snapshot.parse(reply.snapshot);
        let seq = 0;
        const room: Connection = {
          frame,
          self: profile.id,
          send: (x, z, yaw) => {
            if (!socket.connected || current.current !== room) return;
            const length = Math.max(1, Math.hypot(x, z));
            socket.volatile.emit("world.input", {
              sessionId: frame.sessionId,
              seq: ++seq,
              moveX: x / length,
              moveZ: z / length,
              yaw,
            });
            return seq;
          },
        };
        current.current = room;
        setLive(room);
      } catch {
        if (active && socket.id === transport) {
          socket.disconnect();
          clear("Joining timed out. Leave and try again.");
        }
      }
    });
    socket.on("world.snapshot", (data) => {
      const room = current.current;
      if (!room) return;
      const parsed = snapshot.safeParse(data);
      if (
        parsed.success &&
        parsed.data.sessionId === room.frame.sessionId &&
        parsed.data.tick > room.frame.tick
      )
      {
        room.frame = parsed.data;
        setPeer(id => id && !parsed.data.players.some(p=>p.id===id) ? null : id);
      }
    });
    socket.on("disconnect", (reason) => {
      if (reason !== "io client disconnect") clear("Connection interrupted. Waiting to rejoin…");
    });
    socket.on("connect_error", () => clear("Room connection unavailable. Leave and try again."));
    socket.on("world.ended", ({ reason }) => {
      socket.disconnect();
      clear(reason === "replaced" ? "Your walk continued on another device." : "The room is restarting.");
    });
    socket.on("session.ended", async ({ reason }) => {
      socket.disconnect();
      clear("Session ended. Leave and sign in again.");
      if (reason !== "expired") return;
      const { data } = await client.auth.refreshSession();
      if (active && data.session?.user.id === profile.id) {
        clear("Rejoining Hinjewadi…");
        socket.connect();
      }
    });
    socket.connect();
    return () => {
      active = false;
      const room = current.current;
      current.current = null;
      if (room && socket.connected) socket.emit("world.leave", { sessionId: room.frame.sessionId });
      socket.removeAllListeners();
      socket.disconnect();
    };
  }, [origin, profile.id, project]);
  return live ? (
    <><Walk live={live} selectPeer={setPeer} avatar={profile.avatarId} leave={leave} failed={failed} />
      {peer && <WalkerCard key={peer} peer={peer} viewer={profile.id} client={memberClient(project.url,project.key)} close={()=>setPeer(null)} />}</>
  ) : (
    <section>
      <p role="status">{message}</p>
      <button type="button" className="text-button" onClick={leave}>
        Leave walk
      </button>
    </section>
  );
}
