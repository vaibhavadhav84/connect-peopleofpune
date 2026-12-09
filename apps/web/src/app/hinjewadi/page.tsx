import Image from "next/image";
import { realtimeOrigin } from "../../features/world/public-origin";
import { connection } from "next/server";
import { hinjewadi } from "@people-of-pune/world-data/scene";
import { publicIdentityConfig } from "../../features/identity/public-config";
import { WorldEntry } from "../../features/world/entry";

export const metadata = { title: "Hinjewadi walk · People of Pune" };
const directions = [
  "From the arrival point, walk straight through the terracotta arch onto the promenade.",
  "Continue along the promenade. The striped awning and tea counter are on your right.",
  "Follow the pavement past the stall. Look left for the green shelter and golden bus sign.",
];
export default async function HinjewadiPage() {
  await connection();
  return <main className="neighbourhood">
    <header><a href="/" className="wordmark">People of Pune</a><a href="#landmarks">Landmark guide ↓</a></header>
    <div className="world-hero">
      <div><h1>Hinjewadi</h1>
        <p>Walk the campus promenade, from the tea counter to the bus shelter.</p></div>
      <Image unoptimized src="/world/hinjewadi.webp" alt="An overhead view of the campus gate, striped tea stall and green transit shelter along the promenade." width="1120" height="760"/>
    </div>
    <div id="walk-entry"><WorldEntry origin={realtimeOrigin()} project={publicIdentityConfig()}/></div>
    <section className="world-guide" id="landmarks" aria-label="Landmark guide">
      <h2>Landmark guide</h2><ol>{hinjewadi.landmarks.map((point, index) =>
        <li key={point.name}><h3>{point.name}</h3><p>{directions[index]}</p></li>)}</ol>
    </section>
    <footer>Original Hinjewadi-inspired scenery and avatar models by People of Pune.</footer>
  </main>;
}
