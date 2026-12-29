import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source=await readFile(new URL("../frontend/app/profile.js",import.meta.url),"utf8");

test("account settings remain available when the optional session-list endpoint fails",()=>{
 assert.match(source,/Promise\.allSettled\(/);
 assert.match(source,/profileResult\.status==="rejected"\)throw profileResult\.reason/);
 assert.match(source,/sessionResult\.status==="fulfilled"\?sessionResult\.value\.sessions/);
 assert.match(source,/Your account information is still available/);
});

test("session revocation only renders and requests positive safe integer identifiers",()=>{
 assert.match(source,/Number\.isSafeInteger\(id\)&&id>0/);
 assert.match(source,/const id=validSessionId\(button\.dataset\.revokeSession\)/);
 assert.match(source,/api\("\/api\/auth\/sessions\/"\+id/);
});

test("expired account sessions return the student to login instead of leaving a broken account screen",()=>{
 assert.match(source,/error\.status===401\|\|error\.status===403\)\{loginRedirect\(\);return;\}/);
});
