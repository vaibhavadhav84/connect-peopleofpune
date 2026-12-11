import { channel } from "node:diagnostics_channel";
import { randomUUID } from "node:crypto";
import { HttpException, Inject, Injectable, type BeforeApplicationShutdown } from "@nestjs/common";
import { Server, type Socket } from "socket.io";
import type { Server as HttpServer } from "node:http";
import { z } from "zod";
import { joinWorld, leaveWorld, movement, type Profile, type Snapshot } from "@people-of-pune/contracts";
import { createWalk, loadPhysics } from "@people-of-pune/world-data/physics";
import { hinjewadi } from "@people-of-pune/world-data/scene";
import { Database } from "../../platform/database.js";
import { VerifiedMember } from "../identity/identity.js";
import { ProfilesService } from "../profiles/profiles.service.js";

const received = channel("pune.room.received");
const applied = channel("pune.room.applied");
const snapshotSent = channel("pune.room.snapshot");

type Player = {
  hidden:Set<string>;
  id: string;
  sessionId: string;
  socket: Socket;
  avatarId: Profile["avatarId"];
  walk: ReturnType<typeof createWalk>;
  seq: number;
  processed: number;
  x: number;
  z: number;
  yaw: number;
  lastInput: number;
};
const handshake = z.strictObject({
  protocolVersion: z.literal(1),
  accessToken: z.string().min(1).max(4000),
});
const denial = (code: string) => ({ ok: false, error: { code } });
function errorCode(error: unknown) {
  if (error instanceof HttpException) {
    if (error.getStatus() === 401) return "UNAUTHENTICATED";
    if (error.getStatus() === 403) return "FORBIDDEN";
  }
  return "UNAVAILABLE";
}

@Injectable()
export class LiveRoom implements BeforeApplicationShutdown {
  constructor(
    @Inject(Database) private db:Database,
    @Inject(VerifiedMember) private readonly identity: VerifiedMember,
    @Inject(ProfilesService) private readonly profiles: ProfilesService,
  ) {}
  private io?: Server;
  private timer?: NodeJS.Timeout;
  private policyRevision=0;
  visibility(a:string,b:string,hidden:boolean){
    this.policyRevision++;
    for(const [owner,peer] of [[a,b],[b,a]] as const){
      const p=this.players.get(owner);
      if(hidden)p?.hidden.add(peer);else p?.hidden.delete(peer);
    }
  }
  revoke(id:string){
    this.policyRevision++;
    const clients=this.io?.of("/v1").in("member:"+id);
    clients?.emit("session.ended",{reason:"forbidden"});
    clients?.disconnectSockets(true);
  }
  private tick = 0;
  private draining = false;
  private readonly players = new Map<string, Player>();
  private readonly quotas = new Map<string, number>();
  private minute = -1;
  private allow(key: string, limit: number) {
    const minute = Math.floor(Date.now() / 60000);
    if (this.minute !== minute) {
      this.minute = minute;
      this.quotas.clear();
    }
    const n = (this.quotas.get(key) ?? 0) + 1;
    this.quotas.set(key, n);
    return n <= limit;
  }
  async attach(http: HttpServer) {
    await loadPhysics();
    this.io = new Server(http, {
      transports: ["websocket"],
      maxHttpBufferSize: 4096,
      perMessageDeflate: {
        threshold: 1024,
        serverNoContextTakeover: true,
        clientNoContextTakeover: true,
      },
      pingInterval: 10000,
      pingTimeout: 15000,
    });
    const namespace = this.io.of("/v1");
    namespace.use(async (socket, next) => {
      const reject = (code: string) => next(Object.assign(new Error(code), { data: { code } }));
      if (!this.allow("ip:" + socket.handshake.address, 20)) return reject("RATE_LIMITED");
      if (this.draining) return reject("UNAVAILABLE");
      const auth = handshake.safeParse(socket.handshake.auth);
      if (!auth.success)
        return reject(
          socket.handshake.auth?.protocolVersion !== 1 ? "VERSION_UNSUPPORTED" : "UNAUTHENTICATED",
        );
      try {
        const verified = await this.identity.verify(auth.data.accessToken);
        if (!(await this.profiles.getMe(verified.id)).profile) return reject("FORBIDDEN");
        socket.data.identity = verified;
        next();
      } catch (error) {
        reject(errorCode(error));
      }
    });
    namespace.on("connection", (socket) => this.connect(socket));
    this.timer = setInterval(() => this.advance(), 50);
  }
  changed(members:string[], event:"social.changed"|"inbox.changed") {
    this.io?.of("/v1").to(members.map(id=>"member:"+id)).emit(event,{});
  }
  private connect(socket: Socket) {
    void socket.join("member:"+socket.data.identity.id);
    const { id, expires } = socket.data.identity as {
      id: string;
      expires: number;
    };
    const expiry = setTimeout(
      () => {
        socket.emit("session.ended", { reason: "expired" });
        socket.disconnect(true);
      },
      Math.max(0, expires - Date.now()),
    );
    let validating = false;
    const eligibility = setInterval(async () => {
      if (validating || this.players.get(id)?.socket !== socket) return;
      validating = true;
      try {
        const { profile } = await this.profiles.getMe(id);
        if (!profile) throw new Error("Incomplete profile");
        const current = this.players.get(id);
        if (current?.socket === socket) current.avatarId = profile.avatarId;
      } catch {
        socket.emit("session.ended", { reason: "forbidden" });
        socket.disconnect(true);
      } finally {
        validating = false;
      }
    }, 5000);
    let lastLeft = "";
    let bad = 0;
    let second = -1,
      frames = 0;
    socket.on("world.join", async (data, ack) => {
      if (typeof ack !== "function") return;
      if (!this.allow("join:" + id, 6)) return ack(denial("RATE_LIMITED"));
      const parsed = joinWorld.safeParse(data);
      if (!parsed.success) return ack(denial("INVALID_INPUT"));
      if (parsed.data.sceneRevision !== hinjewadi.revision) return ack(denial("SCENE_MISMATCH"));
      try {
        const revision=this.policyRevision;
        const { profile } = await this.profiles.getMe(id);
        const blocks=await this.db.required.memberBlock.findMany({where:{OR:[{blockerId:id},{blockedId:id}]}});
        if(revision!==this.policyRevision)return ack(denial("UNAVAILABLE"));
        if (this.draining) return ack(denial("UNAVAILABLE"));
        if (!socket.connected || expires <= Date.now() || !profile) return ack(denial("FORBIDDEN"));
        let p = this.players.get(id);
        if (!p && this.players.size >= 24) return ack(denial("ROOM_FULL"));
        if (p?.socket !== socket) {
          if (p) {
            p.socket.emit("world.ended", {
              sessionId: p.sessionId,
              reason: "replaced",
            });
            this.release(p);
          }
          p = {
            id,
            hidden:new Set(blocks.map(b=>b.blockerId===id?b.blockedId:b.blockerId)),
            sessionId: randomUUID(),
            socket,
            avatarId: profile.avatarId,
            walk: createWalk(),
            seq: 0,
            processed: 0,
            x: 0,
            z: 0,
            yaw: 0,
            lastInput: 0,
          };
          this.players.set(id, p);
        }
        ack({ ok: true, sessionId: p.sessionId, snapshot: this.frame(p) });
      } catch (error) {
        ack(denial(errorCode(error)));
      }
    });
    socket.on("world.input", (data) => {
      const now = performance.now(),
        bucket = Math.floor(now / 1000);
      if (second !== bucket) {
        second = bucket;
        frames = 0;
      }
      const p = this.players.get(id);
      const parsed = movement.safeParse(data);
      if (
        ++frames > 20 ||
        !parsed.success ||
        !p ||
        p.socket !== socket ||
        parsed.data.sessionId !== p.sessionId ||
        parsed.data.seq <= p.seq
      ) {
        if (++bad >= 80) socket.disconnect(true);
        return;
      }
      bad = Math.max(0, bad - 1);
      const input = parsed.data;
      if (received.hasSubscribers) received.publish({ id: p.id, yaw: input.yaw });
      p.x = input.moveX;
      p.z = input.moveZ;
      p.yaw = input.yaw;
      p.seq = input.seq;
      p.lastInput = now;
    });
    socket.on("world.leave", (data, ack) => {
      if (typeof ack !== "function") return;
      const parsed = leaveWorld.safeParse(data);
      if (!parsed.success) return ack(denial("INVALID_INPUT"));
      const p = this.players.get(id);
      if (p?.socket === socket && p.sessionId === parsed.data.sessionId) {
        lastLeft = p.sessionId;
        this.release(p);
      }
      ack(lastLeft === parsed.data.sessionId ? { ok: true } : denial("SESSION_INVALID"));
    });
    socket.on("disconnect", () => {
      clearInterval(eligibility);
      clearTimeout(expiry);
      const p = this.players.get(id);
      if (p?.socket === socket) this.release(p);
    });
  }
  private release(p: Player) {
    this.players.delete(p.id);
    p.walk.dispose();
  }
  private poses(): Snapshot["players"] {
    return Array.from(this.players.values(), (p) => {
      const { x, y, z } = p.walk.position();
      const mm = (value: number) => Math.round(value * 1000) / 1000;
      return {
        id: p.id,
        avatarId: p.avatarId,
        position: [mm(x), mm(y), mm(z)],
        yaw: p.yaw,
      };
    });
  }
  private frame(receiver: Player, players = this.poses()): Snapshot {
    return {
      sessionId: receiver.sessionId,
      tick: this.tick,
      lastProcessedSeq: receiver.processed,
      players:receiver.hidden.size?players.filter(p=>!receiver.hidden.has(p.id)):players,
    };
  }
  private advance() {
    if (!this.players.size) return;
    this.tick++;
    const now = performance.now();
    for (const p of this.players.values()) {
      const fresh = now - p.lastInput <= 250;
      p.walk.step(fresh ? p.x : 0, fresh ? p.z : 0);
      p.processed = p.seq;
      if (applied.hasSubscribers) applied.publish({ id: p.id, yaw: p.yaw });
    }
    const poses = this.poses();
    for (const p of this.players.values()) {
      const frame = this.frame(p, poses);
      if (!p.socket.conn.transport.writable) continue;
      p.socket.volatile.emit("world.snapshot", frame);
      if (snapshotSent.hasSubscribers) snapshotSent.publish({ receiver: p.id, players: frame.players });
    }
  }
  beforeApplicationShutdown() {
    this.draining = true;
    clearInterval(this.timer);
    for (const p of this.players.values()) {
      p.socket.emit("world.ended", {
        sessionId: p.sessionId,
        reason: "draining",
      });
      this.release(p);
    }
    this.io?.of("/v1").disconnectSockets(true);
    this.io?.engine.close();
  }
}
