#!/usr/bin/env node
// two-key-gate CLI.
//   node scripts/gate-cli.mjs check  -> validate every entry, print its gate state, exit 1 on errors
//   node scripts/gate-cli.mjs due    -> print due=true if an entry's hold ended in the last WINDOW_MIN minutes
//   node scripts/gate-cli.mjs hash   -> print each entry's body hash (copy it into reviews.<name>.body)
// Env: CONTENT_DIR (default examples/content), REVIEWERS (default "claude,gemini"),
//      WINDOW_MIN (default 180), REQUIRE_HUMAN_GO (default true).
import { readdirSync, readFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import yaml from "js-yaml";
import { gate, bodyHash, ISO_WITH_OFFSET, DEFAULT_REVIEWERS } from "../src/gate.mjs";

const DIR = process.env.CONTENT_DIR ?? "examples/content";
const REVIEWERS = process.env.REVIEWERS ? process.env.REVIEWERS.split(",").map((s) => s.trim()) : DEFAULT_REVIEWERS;
// An hourly schedule with a 3-hour window survives late or skipped runs.
const WINDOW_MIN = Number(process.env.WINDOW_MIN ?? 180);
const mode = process.argv[2] ?? "check";
const now = new Date();

function read(file) {
  const m = readFileSync(join(DIR, file), "utf8").replace(/\r\n/g, "\n").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error("no frontmatter");
  return { data: yaml.load(m[1]) ?? {}, body: m[2].trim() };
}

const errors = [];
let due = false;
for (const f of readdirSync(DIR).filter((f) => f.endsWith(".md")).sort()) {
  let e;
  try { e = read(f); } catch (err) { errors.push(`${f}: ${err.message}`); continue; }
  const d = e.data;
  if (!d.title) errors.push(`${f}: title missing`);
  if (!e.body) errors.push(`${f}: empty body`);
  for (const k of REVIEWERS) {
    const r = d.reviews?.[k];
    if (!r || !["pass", "fail", "pending"].includes(r.result)) errors.push(`${f}: reviews.${k}.result must be pass, fail or pending`);
    else if (r.result !== "pending" && (!r.at || !ISO_WITH_OFFSET.test(r.at))) errors.push(`${f}: reviews.${k}.at must be an ISO time with offset, e.g. 2026-12-04T15:58:00+01:00`);
  }
  if (d.human_go === true && !REVIEWERS.every((k) => d.reviews?.[k]?.result === "pass"))
    errors.push(`${f}: human_go is true but not every review has passed`);
  if (mode === "hash") { console.log(`${bodyHash(e.body)}  ${f}`); continue; }
  const g = gate(d, e.body, now, { reviewers: REVIEWERS });
  console.log(`${g.ok ? "LIVE " : "HELD "} ${f}  (${g.reason}${g.publishAt ? `, from ${g.publishAt.toISOString()}` : ""})`);
  if (g.ok && g.publishAt && now - g.publishAt < WINDOW_MIN * 60 * 1000) due = true;
}

if (mode === "due") {
  console.log(`due=${due}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `due=${due}\n`);
}
if (errors.length) { console.error("\n" + errors.join("\n")); process.exit(1); }
