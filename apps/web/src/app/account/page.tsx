import { realtimeOrigin } from "../../features/world/public-origin";
import Link from "next/link";
import { connection } from "next/server";
import { Account } from "../../features/identity/account";
import { publicIdentityConfig } from "../../features/identity/public-config";

export default async function AccountPage() {
  await connection();
  const project = publicIdentityConfig();
  return (
    <main className="account-page">
      <Link href="/" className="wordmark">People of Pune</Link>
      {project ? <Account origin={realtimeOrigin()} url={project.url} publishableKey={project.key} /> : (
        <section className="panel"><h1>Member sign-in</h1><p>Member sign-in is unavailable on this installation.</p></section>
      )}
      <a className="account-map-credit" href="https://www.openstreetmap.org/copyright">Map data © OpenStreetMap contributors</a>
    </main>
  );
}
