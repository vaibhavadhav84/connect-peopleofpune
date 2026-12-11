import assert from "node:assert/strict";
import { appendFileSync, writeFileSync, existsSync, mkdirSync, cpSync } from "node:fs";
import {randomUUID} from "node:crypto";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";

export function prepareArchive(data, dir) {
  const archive = join(dir, "wal-archive");
  mkdirSync(archive, { mode: 0o700 });
  // PostgreSQL executes these commands in a shell. The harness owns this directory.
  assert.match(archive, /^[A-Za-z0-9_./-]+$/);
  appendFileSync(
    join(data, "postgresql.conf"),
    `\narchive_mode=on\narchive_command='test -f "${archive}/%f" || (cp "%p" "${archive}/%f.partial" && mv "${archive}/%f.partial" "${archive}/%f")'\n`,
  );
}
export function baseBackup(postgres, dir) {
  postgres("pg_basebackup", ["-D", join(dir, "backup"), "--checkpoint=fast", "--wal-method=stream"]);
}
export async function restoreDrill({
  postgres,
  adminSql,
  apiOrigin,
  apiChild,
  dir,
  freePort,
  startApp,
  settings,
  runtimeUrl,
  cleanup,
  auth,
}) {
  const from = join(dir, "backup"),
    archive = join(dir, "wal-archive"),
    data = join(dir, "recovered");
  const tables = ["member", "profile", "pair", "thread", "message", "member_block", "report", "case_review"];
  function fingerprint(sql) {
    return Object.fromEntries(
      tables.map((table) => [
        table,
        sql(
          `SELECT count(*)||':'||md5(string_agg(to_jsonb(t)::text,',' ORDER BY to_jsonb(t)::text)) FROM pune.${table} t`,
        ).trim(),
      ]),
    );
  }
  async function command(origin,token,path,method,body,status){
    const res=await fetch(origin+"/api/v1/"+path,{method,headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});
    assert.equal(res.status,status);return res.json();
  }
  const sender=auth.user("recover-sender@example.test"),recipient=auth.user("recover-peer@example.test");
  const a=auth.issue(sender),b=auth.issue(recipient);
  for(const token of [a,b])await command(apiOrigin,token,"me/onboarding","PUT",{displayName:"Recovery fixture",avatarId:"monsoon"},201);
  await command(apiOrigin,a,"relationships/"+recipient.id+"/actions","POST",{action:"request",expectedVersion:0},200);
  const pair=await command(apiOrigin,b,"relationships/"+sender.id+"/actions","POST",{action:"accept",expectedVersion:1},200);
  const path="conversations/"+pair.conversationId+"/messages", payload={clientMessageId:randomUUID(),text:"Recovery fixture message"};
  const committed=await command(apiOrigin,a,path,"POST",payload,201);
  const before = fingerprint(adminSql);
  assert.ok(
    Object.values(before).every((v) => /^[1-9]\d*:/.test(v)),
    "Expected populated fixtures on every safety and social table",
  );
  const erased = adminSql("INSERT INTO pune.member(id) VALUES(gen_random_uuid()) RETURNING id").trim();
  const targetTime = Date.now();
  adminSql("SELECT pg_create_restore_point('pune_pilot_target')");
  const segment = adminSql("SELECT pg_walfile_name(pg_current_wal_lsn())").trim();
  adminSql("DELETE FROM pune.member WHERE id=:'id'::uuid", { id: erased });
  adminSql("CREATE TABLE public.after_restore_target(id integer)");
  adminSql("SELECT pg_switch_wal()");
  for (let i = 0; i < 150 && !existsSync(join(archive, segment)); i++) await wait(100);
  assert.ok(existsSync(join(archive, segment)), "Target WAL was not archived");
  const incident = Date.now(),
    port = await freePort();
  assert.ok(apiChild.kill("SIGKILL"),"Stop the disposable source API");
  cpSync(from, data, { recursive: true, preserveTimestamps: true });
  appendFileSync(
    join(data, "postgresql.auto.conf"),
    `\narchive_mode=off\nrestore_command='cp "${archive}/%f" "%p"'\nrecovery_target_name='pune_pilot_target'\nrecovery_target_action='promote'\n`,
  );
  writeFileSync(join(data, "recovery.signal"), "");
  postgres("pg_ctl", [
    "-w",
    "-D",
    data,
    "-l",
    join(dir, "recovery.log"),
    "-o",
    `-h 127.0.0.1 -p ${port} -k '${dir}'`,
    "start",
  ]);
  cleanup.push(() => postgres("pg_ctl", ["-w", "-D", data, "-m", "fast", "stop"]));
  const sql = (query, ...params) =>
    postgres("psql", ["-XAtq", "-v", "ON_ERROR_STOP=1", "-p", String(port), ...params], { input: query });
  for(let attempt=0;attempt<150 && sql("SELECT pg_is_in_recovery()").trim()==="t";attempt++)await wait(100);
  assert.equal(sql("SELECT pg_is_in_recovery()").trim(), "f");
  assert.equal(sql("SELECT to_regclass('public.after_restore_target') IS NULL").trim(), "t");
  assert.equal(
    sql("SELECT count(*) FROM pune.member WHERE id=:'id'::uuid", "-v", "id=" + erased).trim(),
    "1",
  );
  sql("DELETE FROM pune.member WHERE id=:'id'::uuid", "-v", "id=" + erased);
  assert.deepEqual(fingerprint(sql), before);
  assert.equal(
    sql(
      "SELECT has_column_privilege('pune_runtime','pune.member','role','UPDATE') OR has_table_privilege('pune_runtime','pune.case_review','DELETE')",
    ).trim(),
    "f",
  );
  const dbUrl = new URL(runtimeUrl);
  dbUrl.port = String(port);
  const apiPort = await freePort(),
    origin = "http://127.0.0.1:" + apiPort;
  cleanup.push(
    await startApp(
      "apps/api",
      ["dist/main.js"],
      { ...settings, API_HOST: "127.0.0.1", API_PORT: String(apiPort), DATABASE_URL: dbUrl.href },
      origin + "/health/ready",
    ),
  );
  for (const [email, status] of [
    ["staff-safety@example.test", 200],
    ["target-safety@example.test", 403],
  ]) {
    const token = auth.issue(auth.user(email));
    assert.equal(
      (await fetch(origin + "/api/v1/me", { headers: { Authorization: "Bearer " + token } })).status,
      status,
    );
  }
  const replay=await command(origin,a,path,"POST",payload,200);
  assert.deepEqual(replay,committed);
  assert.deepEqual(fingerprint(sql),before);
  console.log(
    JSON.stringify({
      drill: "isolated physical backup and WAL replay",
      postgres: sql("SHOW server_version").trim(),
      sourceToTargetGapMs: incident - targetTime,
      restoreToAuthorisedApiMs: Date.now() - incident,
      rows: Object.fromEntries(Object.entries(before).map(([k, v]) => [k, Number(v.split(":")[0])])),
      checks: [
        "post-target marker excluded",
        "synthetic pending erasure reapplied",
        "all product rows matched",
        "runtime grants",
        "restored API active and suspended access",
        "committed send retried after source API termination and WAL recovery",
      ],
    }),
  );
}
