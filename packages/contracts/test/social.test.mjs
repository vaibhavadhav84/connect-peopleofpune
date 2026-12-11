import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { actionInput, sendInput, seq } from "../dist/index.js";

test("a member supplies a decision and observed version, never the actor", () => {
  assert.ok(actionInput.safeParse({action:"accept",expectedVersion:1}).success);
  for (const input of [{action:"force",expectedVersion:0},{action:"accept",expectedVersion:-1},
    {action:"request",expectedVersion:0,senderId:randomUUID()}]) assert.equal(actionInput.safeParse(input).success,false);
});
test("private text is bounded by code points and sequences fit a PostgreSQL bigint", () => {
  const clientMessageId=randomUUID();
  assert.equal(sendInput.parse({clientMessageId,text:"  tea?  "}).text,"tea?");
  assert.ok(sendInput.safeParse({clientMessageId,text:"🙂".repeat(2000)}).success);
  for(const text of [" ","🙂".repeat(2001),"\0","\ud800"])assert.equal(sendInput.safeParse({clientMessageId,text}).success,false);
  assert.ok(seq.safeParse("9223372036854775807").success);
  for(const n of ["-1","01","9223372036854775808"])assert.equal(seq.safeParse(n).success,false);
});
