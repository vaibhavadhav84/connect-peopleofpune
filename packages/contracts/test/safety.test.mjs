import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import test from "node:test";
import {reportInput,resolveInput,receipt} from "../dist/index.js";
test("member reports and receipts exclude moderator authority and evidence",()=>{
 const input={clientReportId:randomUUID(),targetId:randomUUID(),category:"spam"};
 assert.ok(reportInput.safeParse({...input,details:"🙂".repeat(1000)}).success);
 for(const extra of [{details:"🙂".repeat(1001)},{category:"unknown"},{evidence:{text:"custom"}},{moderatorId:randomUUID()}])
   assert.equal(reportInput.safeParse({...input,...extra}).success,false);
 assert.equal(receipt.safeParse({id:randomUUID(),createdAt:new Date().toISOString(),review:"open"}).success,false);
});
test("closing a case requires a documented decision",()=>{
 assert.deepEqual(resolveInput.parse({decision:"dismiss",reason:"  reviewed  "}),{decision:"dismiss",reason:"reviewed"});
 for(const input of [{decision:"suspend",reason:" "},{decision:"promote",reason:"reviewed"},{decision:"dismiss",reason:"x".repeat(501)}])
   assert.equal(resolveInput.safeParse(input).success,false);
});
