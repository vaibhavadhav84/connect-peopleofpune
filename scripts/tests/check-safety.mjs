import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
export async function checkSafety(api, auth, sql) {
  const members = await Promise.all(
    ["reporter", "target", "staff", "outsider"].map(async (name) => {
      const user = auth.user(name + "-safety@example.test"),
        token = auth.issue(user);
      assert.equal(
        (await api("me/onboarding", token, "PUT", { displayName: name, avatarId: "monsoon", listed: true }))
          .status,
        201,
      );
      return { ...user, token };
    }),
  );
  const [a, b, m, c] = members;
  sql("UPDATE pune.member SET role='moderator' WHERE id=:'id'::uuid", { id: m.id });
  const staff = auth.issue(m, { aal: "aal2" });
  assert.equal((await api("moderation/reports", m.token)).status, 403);
  assert.equal((await api("moderation/reports", auth.issue(c, { aal: "aal2" }))).status, 403);
  const act = (x, y, action, expectedVersion) =>
    api("relationships/" + y.id + "/actions", x.token, "POST", { action, expectedVersion });
  await act(a, b, "request", 0);
  const thread = (await act(b, a, "accept", 1)).body.conversationId;
  const path = "conversations/" + thread + "/messages";
  const msg = { clientMessageId: randomUUID(), text: "reported text" };
  const sent = await api(path, b.token, "POST", msg);
  const block = (x, y, method) => api("me/blocks/" + y.id, x.token, method);
  const [blocked, race] = await Promise.all([
    block(a, b, "PUT"),
    api(path, b.token, "POST", { ...msg, clientMessageId: randomUUID() }),
  ]);
  assert.equal(blocked.status, 204);
  assert.ok([201, 404].includes(race.status));
  assert.equal((await api(path, b.token, "POST", msg)).status, 404);
  assert.equal((await block(a, b, "PUT")).status, 204);
  assert.equal((await api("people/" + a.id, b.token)).status, 404);
  assert.equal((await api("me/blocks", a.token)).body.items[0].peerId, b.id);
  const report = {
    clientReportId: randomUUID(),
    targetId: b.id,
    messageId: sent.body.id,
    category: "other",
    details: "review",
  };
  assert.equal((await api("reports", c.token, "POST", report)).status, 404);
  const [one, two] = await Promise.all([
    api("reports", a.token, "POST", report),
    api("reports", a.token, "POST", report),
  ]);
  assert.deepEqual([one.status, two.status].sort(), [200, 201]);
  assert.deepEqual(one.body, two.body);
  assert.equal((await api("reports", a.token, "POST", { ...report, details: "changed" })).status, 409);
  assert.equal((await block(b, a, "PUT")).status, 204);
  assert.equal((await block(a, b, "DELETE")).status, 204);
  assert.equal((await api("people/" + b.id, a.token)).status, 404);
  await block(b, a, "DELETE");
  assert.equal((await api("people/" + b.id, a.token)).body.relationship.state, "none");
  assert.equal((await api(path, a.token)).status, 404);
  const detail = "moderation/reports/" + one.body.id;
  assert.deepEqual((await api(detail, staff)).body.evidence, { text: msg.text });
  assert.equal((await api(detail, a.token)).status, 403);
  const review = { decision: "suspend", reason: "Reviewed evidence" };
  sql("UPDATE pune.member SET role='moderator' WHERE id=:'id'::uuid", { id: a.id });
  assert.equal(
    (await api(detail + "/resolution", auth.issue(a, { aal: "aal2" }), "POST", review)).status,
    403,
  );
  const results = await Promise.all([
    api(detail + "/resolution", staff, "POST", review),
    api(detail + "/resolution", staff, "POST", review),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal((await api("me", b.token)).status, 403);
  assert.equal((await api(detail, staff)).body.review.moderatorId, m.id);
  assert.equal((await api("moderation/reports?status=closed", staff)).body.items[0].id, one.body.id);
  console.log(
    "Passed bidirectional blocks, block/send concurrency, post-block evidence, retry, staff assurance, self-review denial, atomic closure and suspension.",
  );
}
