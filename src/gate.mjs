// two-key-gate: decides whether a piece of AI-assisted writing may be published.
// Rule: every listed reviewer must have passed the exact body text being published,
// then a hold period must pass, then (by default) the human author must say yes.
// Each review records `body` = first 12 hex chars of sha256 of the body it reviewed,
// so any edit after review voids that review.
import { createHash } from "node:crypto";

export const DEFAULT_REVIEWERS = ["claude", "gemini"];
export const DEFAULT_HOLD_HOURS = 2;
export const ISO_WITH_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

// Human approval is required unless REQUIRE_HUMAN_GO is set to "false".
export function requireHumanGo(env = process.env) {
  return (env.REQUIRE_HUMAN_GO ?? "true").toLowerCase() !== "false";
}

// Hash of the body only (frontmatter excluded), with line endings and outer whitespace normalised.
export function bodyHash(body = "") {
  const norm = body.replace(/\r\n/g, "\n").trim();
  return createHash("sha256").update(norm, "utf8").digest("hex").slice(0, 12);
}

// Returns { ok, reason, publishAt } for one entry's frontmatter `data` and markdown `body`.
export function gate(data, body, now = new Date(), opts = {}) {
  const reviewers = opts.reviewers ?? DEFAULT_REVIEWERS;
  const holdHours = opts.holdHours ?? DEFAULT_HOLD_HOURS;
  const needGo = opts.requireHumanGo ?? requireHumanGo();
  const r = data.reviews ?? {};
  const h = bodyHash(body);
  const times = [];
  for (const k of reviewers) {
    if (!r[k] || r[k].result !== "pass") return { ok: false, reason: `review ${k} not passed` };
    if (!r[k].at || !ISO_WITH_OFFSET.test(r[k].at)) return { ok: false, reason: `review ${k} time missing or without offset` };
    if (r[k].body !== h) return { ok: false, reason: `review ${k} was for a different text (body ${r[k].body ?? "none"} != ${h})` };
    times.push(new Date(r[k].at).getTime());
  }
  const last = new Date(Math.max(...times));
  if (Number.isNaN(last.getTime())) return { ok: false, reason: "review time unreadable" };
  const publishAt = new Date(last.getTime() + holdHours * 3600 * 1000);
  if (needGo && data.human_go !== true) return { ok: false, reason: "waiting for the author's go", publishAt };
  if (now < publishAt) return { ok: false, reason: `in ${holdHours}-hour hold`, publishAt };
  return { ok: true, reason: "published", publishAt };
}
