// Run: node --test "test/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { gate, bodyHash } from "../src/gate.mjs";

const body = "A reviewed text.";
const h = bodyHash(body);
const at = "2026-12-05T01:00:00+01:00";
const ok = { result: "pass", at, body: h };
const base = { reviews: { claude: ok, gemini: ok }, human_go: true };
const later = new Date("2026-12-05T03:01:00+01:00");

test("publishes when both reviews pass the exact text, hold is over and the author said yes", () => {
  assert.equal(gate(base, body, later).ok, true);
});
test("an edit after review voids the reviews", () => {
  assert.match(gate(base, body + " One more word.", later).reason, /different text/);
});
test("approve-with-changes is not a pass", () => {
  const d = { ...base, reviews: { ...base.reviews, gemini: { ...ok, result: "fail" } } };
  assert.equal(gate(d, body, later).ok, false);
});
test("holds for two hours after the later review", () => {
  assert.match(gate(base, body, new Date("2026-12-05T02:30:00+01:00")).reason, /hold/);
});
test("waits for the author's go", () => {
  assert.match(gate({ ...base, human_go: false }, body, later).reason, /author/);
});
test("line endings and outer whitespace do not change the hash", () => {
  assert.equal(bodyHash("a\r\nb\n"), bodyHash("a\nb"));
});
