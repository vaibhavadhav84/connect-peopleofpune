import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function checkSocial(api, auth, adminSql) {
  const accounts = await Promise.all(
    ["one", "two", "outsider"].map(async (name) => {
      const user = auth.user(`social-${name}@example.test`),
        token = auth.issue(user);
      assert.equal(
        (await api("me/onboarding", token, "PUT", { displayName: name, avatarId: "monsoon" })).status,
        201,
      );
      return { id: user.id, token };
    }),
  );
  const [a, b, c] = accounts;
  const act = (from, to, action, expectedVersion) =>
    api(`relationships/${to.id}/actions`, from.token, "POST", { action, expectedVersion });
  const raced = await Promise.all([act(a, b, "request", 0), act(b, a, "request", 0)]);
  assert.deepEqual(raced.map((r) => r.status).sort(), [200, 409]);
  const [sender, recipient] = raced[0].status === 200 ? [a, b] : [b, a];
  assert.equal((await act(sender, recipient, "accept", 1)).status, 403);
  assert.equal((await api("relationships?state=pending", recipient.token)).body.items[0].peerId, sender.id);
  const accepted = await act(recipient, sender, "accept", 1);
  assert.equal(accepted.status, 200);
  const thread = accepted.body.conversationId,
    path = `conversations/${thread}/messages`;
  assert.equal((await api("conversations", sender.token)).body.items[0].id, thread);
  const body = { clientMessageId: randomUUID(), text: "hello" };
  const retry = await Promise.all([api(path, a.token, "POST", body), api(path, a.token, "POST", body)]);
  assert.deepEqual(retry.map((r) => r.status).sort(), [200, 201]);
  assert.deepEqual(retry[0].body, retry[1].body);
  assert.equal((await api(path, a.token, "POST", { ...body, text: "changed" })).status, 409);
  const sends = await Promise.all(
    Array.from({ length: 11 }, (_, i) =>
      api(path, b.token, "POST", { clientMessageId: randomUUID(), text: String(i) }),
    ),
  );
  assert.ok(sends.every((r) => r.status === 201));
  assert.deepEqual(
    (await api(path + "?limit=2", a.token)).body.items.map((m) => m.seq),
    ["11", "12"],
  );
  assert.deepEqual(
    (await api(path + "?limit=2&afterSeq=8", a.token)).body.items.map((m) => m.seq),
    ["9", "10"],
  );
  assert.deepEqual(
    (await api(path + "?limit=2&beforeSeq=11", b.token)).body.items.map((m) => m.seq),
    ["9", "10"],
  );
  assert.equal((await api(path, c.token)).status, 404);
  assert.equal((await api(path, c.token, "POST", body)).status, 404);
  assert.equal((await act(a, b, "disconnect", 2)).status, 200);
  assert.equal((await api(path, a.token)).status, 404);
  assert.equal((await api(path, b.token, "POST", body)).status, 404);
  assert.equal((await act(a, b, "request", 3)).status, 200);
  const newer = await act(b, a, "accept", 4);
  assert.notEqual(newer.body.conversationId, thread);
  assert.deepEqual(
    (await api(`conversations/${newer.body.conversationId}/messages`, a.token)).body.items,
    [],
  );
  assert.equal((await api(path, a.token)).status, 404);
  adminSql("INSERT INTO pune.member_block VALUES (:'a'::uuid, :'b'::uuid);", { a: a.id, b: b.id });
  assert.equal((await api(`conversations/${newer.body.conversationId}/messages`, b.token)).status, 404);
  assert.deepEqual((await api("relationships", b.token)).body.items, []);
  assert.equal((await act(c, b, "request", 0)).status, 200);
  assert.equal((await act(b, c, "decline", 1)).status, 200);
  assert.equal((await act(c, b, "request", 2)).status, 200);
  assert.equal((await act(c, b, "cancel", 3)).status, 200);
  console.log(
    "Passed crossed requests, role and version checks, message retries, private pagination, closure, reconnection and block visibility.",
  );
}
