import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout } from "node:timers/promises";
import {checkIngress} from "./pilot/staging.mjs";
import {pilotLoad} from "./pilot/load.mjs";
import {prepareArchive,baseBackup,restoreDrill} from "./pilot/restore.mjs";
import { startNetem } from "./soak/netem.mjs";
import { checkSoak } from "./soak/run.mjs";
import { checkRoom } from "./tests/check-room.mjs";
import { checkMemberApi } from "./tests/check-member-api.mjs";
import { checkWalkBrowser } from "./tests/check-walk-browser.mjs";
import { checkMemberBrowser } from "./tests/check-member-browser.mjs";
import { startLocalAuth } from "./tests/local-auth.mjs";

async function freePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address();
  await new Promise((resolve) => server.close(resolve));
  return port;
}

async function startApp(cwd, args, env, healthUrl, ipc = false) {
  const child = spawn(process.execPath, args, {
    cwd, env: { ...process.env, ...env, NEXT_TELEMETRY_DISABLED: "1" }, stdio: ipc ? ["ignore","inherit","inherit","ipc"] : "inherit",
  });
  const closed = once(child, "close");
  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM");
    await closed;
  };
  try {
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null || child.signalCode !== null) throw new Error(`${cwd} exited during startup`);
      const response = await fetch(healthUrl, { signal: AbortSignal.timeout(1000) }).catch(() => null);
      await response?.body?.cancel();
      if (response?.ok) return Object.assign(stop,{child});
      await setTimeout(100);
    }
    throw new Error(`Timed out waiting for ${healthUrl}`);
  } catch (error) {
    await stop();
    throw error;
  }
}

// Always provision our own disposable cluster, even if the shell contains hosted
// database credentials. Only the generated loopback credentials reach Prisma.
const bin = process.env.PG_BIN || execFileSync("pg_config", ["--bindir"], { encoding: "utf8" }).trim();
const dir = mkdtempSync(join(tmpdir(), "pune-identity-"));
const dataDir = join(dir, "data");
const password = randomBytes(24).toString("hex");
const appPassword = randomBytes(24).toString("hex");
const pwfile = join(dir, "password");
writeFileSync(pwfile, password, { mode: 0o600 });
const dbPort = await freePort();
const admin = {
  ...process.env, PGUSER: "pune_test_owner", PGHOST: "127.0.0.1", PGPORT: String(dbPort),
  PGDATABASE: "postgres", PGPASSWORD: password,
};
const ownerUrl = `postgresql://${admin.PGUSER}:${password}@127.0.0.1:${dbPort}/postgres?schema=pune`;
const runtimeUrl = `postgresql://pune_runtime:${appPassword}@127.0.0.1:${dbPort}/postgres?schema=pune`;
function postgres(command, args, options = {}) {
  return execFileSync(join(bin, command), args, { env: admin, encoding: "utf8", ...options });
}
function adminSql(sql, vars = {}) {
  const values = Object.entries(vars).flatMap(([key, value]) => ["--set", `${key}=${value}`]);
  return postgres("psql", ["-XAtq", "--set", "ON_ERROR_STOP=1", ...values], { input: sql });
}
const cleanup = [];
try {
  postgres("initdb", [
    "-D", dataDir, "--username", admin.PGUSER, "--pwfile", pwfile,
    "--auth-local=trust", "--auth-host=scram-sha-256", "--encoding=UTF8", "--no-locale",
  ]);
  const recovery=process.argv.includes("--restore");
  if(recovery)prepareArchive(dataDir,dir);
  postgres("pg_ctl", ["-w", "-D", dataDir, "-l", join(dir, "postgres.log"), "-o", `-h 127.0.0.1 -p ${dbPort} -k '${dir}'`, "start"]);
  cleanup.push(() => postgres("pg_ctl", ["-w", "-D", dataDir, "-m", "fast", "stop"]));
  execFileSync("pnpm", ["--filter", "@people-of-pune/api", "db:migrate"], {
    env: { ...admin, DATABASE_URL: ownerUrl, DIRECT_DATABASE_URL: ownerUrl }, stdio: "inherit",
  });
  postgres("psql", ["-Xq", "--set", "ON_ERROR_STOP=1", "-f", "infra/runtime-access.sql"], {
    env: { ...admin, POSTGRES_APP_PASSWORD: appPassword },
  });
  assert.equal(adminSql("SELECT has_schema_privilege('pune_runtime','pune','CREATE');").trim(), "f");
  assert.equal(adminSql("SELECT has_column_privilege('pune_runtime','pune.member','role','UPDATE');").trim(), "f");

  const grants = postgres("psql", ["-XAtq", "--set", "ON_ERROR_STOP=1", "-f", "scripts/tests/runtime-grants.sql"], {
    env: { ...admin, PGUSER: "pune_runtime", PGPASSWORD: appPassword },
  });
  assert.equal(grants.trim(), "t", "Serving role must pass the release privilege checks.");
  if(recovery)baseBackup(postgres,dir);
  const webPort = await freePort();
  const webOrigin = `http://127.0.0.1:${webPort}`;
  const auth = await startLocalAuth(webOrigin);
  cleanup.push(auth.close);
  const settings = { SUPABASE_URL: auth.origin, SUPABASE_PUBLISHABLE_KEY: auth.publishableKey };
  const apiPort = await freePort();
  const apiOrigin = `http://127.0.0.1:${apiPort}`;
  const soak = process.argv.includes("--soak");
  const apiStop = await startApp("apps/api", soak ? ["--expose-gc","--require","../../scripts/soak/memory.cjs","dist/main.js"] : ["dist/main.js"], {
    ...settings, API_HOST: "127.0.0.1", API_PORT: String(apiPort), DATABASE_URL: runtimeUrl,
  }, `${apiOrigin}/health/ready`,soak);
  cleanup.push(apiStop);
  let realtimeOrigin=apiOrigin;
  if(soak){
    const shapedPort=await freePort();
    cleanup.push(await startNetem(apiPort,shapedPort));
    realtimeOrigin=`http://127.0.0.1:${shapedPort}`;
  }
  const load=process.argv.includes("--pilot-load");
  const walk = process.argv.includes("--walk");
  if (process.argv.includes("--room")) await checkRoom(apiOrigin, auth, adminSql);
  else if (!walk && !soak && !load) await checkMemberApi(apiOrigin, auth, adminSql);
  if(recovery)await restoreDrill({postgres,adminSql,apiOrigin,apiChild:apiStop.child,dir,freePort,startApp,settings,runtimeUrl,cleanup,auth});
  if (!process.argv.includes("--api-only")) {
    cleanup.push(await startApp("apps/web", ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(webPort)], {
      ...settings, PUBLIC_REALTIME_ORIGIN: realtimeOrigin, API_ORIGIN: apiOrigin,
    }, webOrigin));
    if(load)await pilotLoad({apiOrigin,webOrigin,auth,adminSql});
    else if(soak) await checkSoak({apiOrigin,webOrigin,realtimeOrigin,auth,adminSql,api:apiStop.child});
    else if (walk) await checkWalkBrowser(webOrigin, auth);
    else {
      await checkIngress(webOrigin, realtimeOrigin);
      await checkMemberBrowser(webOrigin, auth);
    }
  }
} finally {
  try {
    for (const stop of cleanup.reverse()) await stop();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
