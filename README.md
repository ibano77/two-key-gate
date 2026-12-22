# two-key-gate

Publish AI-assisted writing only after two other AI systems have reviewed the exact text, a cooling-off period has passed, and a human has said yes.

This is the gate behind [ibano.ai](https://ibano.ai). The reasoning is in the essay "Two keys" on that site.

## The rule

1. The model that wrote a piece never reviews it.
2. Every listed reviewer (by default `claude` and `gemini`) must record a **pass**. "Approve with changes" is not a pass: make the edits and review again.
3. Each review records a fingerprint of the body it reviewed. Change one word and the review no longer counts.
4. After the later review, a hold (default 2 hours) must pass.
5. The author must set `human_go: true`.

If any check fails, the entry is left out of the build.

## An entry

```yaml
---
title: "My post"
reviews:
  claude: { result: pass, at: "2026-12-05T01:00:00+01:00", by: "Claude Fable", body: "4319bbb0a28e" }
  gemini: { result: pass, at: "2026-12-05T01:20:00+01:00", by: "Gemini", body: "4319bbb0a28e" }
human_go: true
---
Body text.
```

`body` is the first 12 hex characters of the SHA-256 of the body (frontmatter excluded, line endings normalised). Get it with `npm run hash`.

## Use

```sh
npm install
npm test                                   # the gate's own tests
CONTENT_DIR=src/content/posts npm run check
```

In your site build, call `gate(data, body)` from `src/gate.mjs` and render only entries where `ok` is true. `.github/workflows/gate.yml` is an example that validates entries on every PR and, once a day, calls your host's rebuild hook when an entry's hold has ended.

Environment: `CONTENT_DIR`, `REVIEWERS` (comma-separated), `WINDOW_MIN`, `REQUIRE_HUMAN_GO`.

## Limits

The gate checks records; it cannot check that a review really happened or was any good. It is a practice, not a proof. Redacting text before it goes to an outside reviewer is your job, and automatic redaction is never perfect.

## Licence

MIT
