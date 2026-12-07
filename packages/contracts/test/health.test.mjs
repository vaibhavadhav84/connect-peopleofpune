import assert from "node:assert/strict";
import test from "node:test";
import { z } from "zod";
import { liveness, ready, unavailable } from "../dist/index.js";
import spec from "../openapi.json" with { type: "json" };

// These fixtures are the v1 consumer's promises, independent of the editable spec.
const probes = [
  ["/health/live", "getLiveness", "200", "ok", liveness],
  ["/health/ready", "getReadiness", "200", "ready", ready],
  ["/health/ready", "getReadiness", "503", "unavailable", unavailable],
];

for (const [path, operationId, code, status, validator] of probes) {
  test(`v1 GET ${path} returning ${code} preserves its contract`, () => {
    assert.equal(spec.openapi, "3.1.2");
    const operation = spec.paths[path].get;
    assert.equal(operation.operationId, operationId);
    assert.deepEqual(operation.security, []);
    const { schema, example } = operation.responses[code].content["application/json"];
    assert.equal(schema.type, "object");
    assert.ok(schema.required.includes("status"));
    assert.deepEqual(schema.properties.status, { type: "string", const: status });
    const runtimeSchema = z.toJSONSchema(validator, { io: "input" });
    assert.deepEqual(runtimeSchema.required, schema.required);
    assert.deepEqual(runtimeSchema.properties, schema.properties);
    assert.deepEqual(validator.parse(example), { status });
    assert.equal(validator.safeParse({ status, extra: true }).success, true);
    for (const invalid of [null, {}, { status: 200 }, { status: "unknown" }]) {
      assert.equal(validator.safeParse(invalid).success, false);
    }
  });
}
