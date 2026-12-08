import assert from "node:assert/strict";
import test from "node:test";
import { avatarIds, onboardingInput, profilePatch } from "../dist/index.js";
import spec from "../openapi.json" with { type: "json" };

test("profile mutations retain the v1 inputs and Unicode length limits", () => {
  const schemas = spec.components.schemas;
  assert.deepEqual(schemas.OnboardingInput.required, ["displayName", "avatarId"]);
  assert.deepEqual(schemas.ProfilePatch.required, ["expectedRevision"]);
  assert.deepEqual(schemas.MyProfile.properties.avatarId.enum, avatarIds);
  const input = { displayName: "🌱".repeat(60), avatarId: "banyan" };
  assert.ok(onboardingInput.safeParse(input).success);
  for (const change of [{ displayName: input.displayName + "a" }, { displayName: " " }, { role: "moderator" }, { avatarId: "missing" }]) {
    assert.equal(onboardingInput.safeParse({ ...input, ...change }).success, false);
  }
  assert.equal(profilePatch.safeParse({ expectedRevision: 1 }).success, false);
  assert.ok(profilePatch.safeParse({ expectedRevision: 1, listed: false }).success);
});
