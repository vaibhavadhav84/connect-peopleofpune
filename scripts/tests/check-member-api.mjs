import { setTimeout } from "node:timers/promises";
import assert from "node:assert/strict";

export async function checkMemberApi(origin, auth, adminSql) {
  async function api(path, token, method = "GET", body) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(`${origin}/api/v1/${path}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json(), headers: response.headers };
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
    error({ status: response.status, body: await response.json() }, status, code);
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
  auth.rotateKey();
  // The verifier limits refreshes on unknown signing keys to once every five seconds.
  await setTimeout(5100);
  assert.equal((await api("me", auth.issue(other))).status, 200);
  console.log("Passed signing-key rotation, signed identity, private bootstrap, simultaneous onboarding, revision conflict and suspension checks.");
}
