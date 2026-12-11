import { checkSafety } from "./check-safety.mjs";
import { checkSocial } from "./check-social.mjs";
import { setTimeout } from "node:timers/promises";
import assert from "node:assert/strict";

export async function checkMemberApi(origin, auth, adminSql) {
  async function api(path, token, method = "GET", body) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${origin}/api/v1/${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: response.status===204?null:await response.json(), headers: response.headers };
  }
  function error(response, status, code) {
    assert.equal(response.status, status);
    assert.equal(response.body.error.code, code);
    assert.match(response.body.error.requestId, /^[0-9a-f-]{36}$/);
  }

  const account = auth.user("api-member@example.test");
  const token = auth.issue(account);
  const other = auth.user("other-member@example.test");
  const otherToken = auth.issue(other);
  for (const invalid of [
    undefined, auth.issue(account, { exp: 1 }), auth.issue(account, { aud: "another-app" }),
    auth.issue(account, { iss: auth.origin }), auth.issue({ ...account, email_confirmed_at: null }),
  ]) {
    error(await api("me", invalid), 401, "UNAUTHENTICATED");
  }
  const pending = await api("me", token);
  assert.equal(pending.status, 200);
  assert.deepEqual(pending.body, { onboarding: "pending", profile: null });
  assert.match(pending.headers.get("cache-control") ?? "", /no-store/);
  const avatars = await api("avatars", token);
  assert.equal(avatars.status, 200);
  assert.deepEqual(avatars.body.items.map((a) => a.id).sort(), ["banyan", "marigold", "monsoon"]);
  error(await api("me/profile", token, "PATCH", { expectedRevision: 1, listed: true }), 403, "FORBIDDEN");
  const original = { displayName: "  Pune Member  ", avatarId: "banyan" };
  for (const [body, status, code] of [
    ["{", 400, "INVALID_INPUT"],
    [JSON.stringify({ headline: "a".repeat(16384) }), 413, "TOO_LARGE"],
  ]) {
    const response = await fetch(`${origin}/api/v1/me/onboarding`, {
      method: "PUT", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body,
    });
    error({ status: response.status, body: response.status===204?null:await response.json() }, status, code);
  }
  for (const invalid of [
    { ...original, avatarId: "missing" }, { ...original, displayName: "  " },
    { ...original, role: "moderator" }, { ...original, headline: "a".repeat(121) },
  ]) {
    error(await api("me/onboarding", token, "PUT", invalid), 400, "INVALID_INPUT");
  }
  const competing = await Promise.all(Array.from({ length: 8 }, () => api("me/onboarding", token, "PUT", original)));
  assert.deepEqual(competing.map((r) => r.status).sort(), [200, 200, 200, 200, 200, 200, 200, 201]);
  const profile = competing[0].body;
  for (const response of competing) assert.deepEqual(response.body, profile);
  assert.deepEqual(profile, { id: account.id, displayName: "Pune Member", headline: "", avatarId: "banyan", listed: false, revision: 1 });
  error(await api("me/profile", otherToken, "PATCH", { id: account.id, expectedRevision: 1, listed: true }), 400, "INVALID_INPUT");
  const changes = await Promise.all(["First", "Second"].map((headline) => api("me/profile", token, "PATCH", {
    expectedRevision: 1, headline, listed: true,
  })));
  assert.deepEqual(changes.map((r) => r.status).sort(), [200, 409]);
  error(changes.find((r) => r.status === 409), 409, "STALE_VERSION");
  const saved = changes.find((r) => r.status === 200).body;
  assert.equal(saved.revision, 2);
  assert.equal(saved.listed, true);
  const replay = await api("me/onboarding", token, "PUT", { displayName: "Changed", avatarId: "monsoon" });
  assert.equal(replay.status, 200);
  assert.deepEqual(replay.body, saved);
  assert.deepEqual((await api("me", otherToken)).body, { onboarding: "pending", profile: null });
  adminSql("UPDATE pune.member SET status = 'suspended' WHERE id = :'id'::uuid;", { id: account.id });
  for (const path of ["me", "avatars"]) error(await api(path, token), 403, "FORBIDDEN");
  error(await api("me/profile", token, "PATCH", { expectedRevision: 2, listed: false }), 403, "FORBIDDEN");
  error(await api("people", undefined), 401, "UNAUTHENTICATED");
  error(await api("people", otherToken), 403, "FORBIDDEN");
  error(await api("people", token), 403, "FORBIDDEN");
  await api("me/onboarding", otherToken, "PUT", { displayName: "Reader", avatarId: "banyan", listed: true });
  const peers = [];
  for (let i = 0; i < 4; i++) {
    const peer = auth.user(`directory-${i}@example.test`);
    peers.push(peer);
    assert.equal((await api("me/onboarding", auth.issue(peer), "PUT", {
      displayName: "Pune Neighbour", headline: "Design practice", avatarId: "monsoon", listed: i !== 3,
    })).status, 201);
  }
  const block = (a,b) => adminSql("INSERT INTO pune.member_block VALUES (:'a'::uuid, :'b'::uuid);", { a, b });
  block(peers[2].id, other.id);
  const first = await api("people?q=dEs&limit=1", otherToken);
  assert.equal(first.status, 200);
  assert.deepEqual(Object.keys(first.body.items[0]).sort(), ["avatarId","displayName","headline","id"]);
  const next = first.body.nextCursor;
  assert.ok(next);
  const second = await api(`people?q=dEs&limit=1&cursor=${next}`, otherToken);
  assert.equal(second.body.nextCursor, null);
  assert.deepEqual([...first.body.items,...second.body.items].map(p => p.id), peers.slice(0,2).map(p => p.id).sort());
  for (const path of ["people?limit=51","people?cursor=invalid",`people?q=pune&cursor=${next}`]) error(await api(path,otherToken),400,"INVALID_INPUT");
  error(await api(`people?q=dEs&cursor=${next}`,auth.issue(peers[0])),400,"INVALID_INPUT");
  assert.deepEqual((await api("people?q=%25",otherToken)).body.items, []);
  const cardPath = id => `people/${id}`;
  const unlisted = await api(cardPath(peers[3].id), otherToken);
  assert.equal(unlisted.status,200);
  assert.deepEqual(Object.keys(unlisted.body.profile).sort(), ["avatarId","displayName","headline","id"]);
  error(await api(cardPath(peers[2].id),otherToken),404,"NOT_AVAILABLE");
  error(await api(cardPath(account.id),otherToken),404,"NOT_AVAILABLE");
  error(await api(cardPath(peers[3].id),token),403,"FORBIDDEN");
  block(other.id, peers[0].id);
  error(await api(cardPath(peers[0].id),otherToken),404,"NOT_AVAILABLE");
  assert.deepEqual((await api("people", otherToken)).body.items.map(p => p.id), [peers[1].id]);
  assert.equal((await api("me/profile",auth.issue(peers[1]),"PATCH",{expectedRevision:1,listed:false})).status,200);
  assert.deepEqual((await api("people", otherToken)).body.items, []);
  await checkSocial(api,auth,adminSql);
  await checkSafety(api,auth,adminSql);
  auth.rotateKey();
  // The verifier limits refreshes on unknown signing keys to once every five seconds.
  await setTimeout(5100);
  assert.equal((await api("me", auth.issue(other))).status, 200);
  console.log("Passed signing-key rotation, signed identity, private bootstrap, simultaneous onboarding, revision conflict and suspension checks.");
}
