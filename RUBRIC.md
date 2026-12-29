# Rubric

Blocking (any failure = not accepted):
- Behaviour preserved: de-dupe/filter/score/sort/window/toggle/debounce
  semantics exactly as in `task.md`, verified against an independent
  brute-force oracle on seeded random data.
- Slim rows: exactly the nine view-model keys; no heavy fields.
- Page payloads: load/search/reach-bottom each < 20 KB, like patch
  < 200 bytes, first window = 30 rows, `total` correct.
- `buildFeed` 20,000 items inside the verifier time budget.
- Input not mutated; unknown-id toggle and end-of-list scroll are safe.

Quality (graded):
- Algorithmic clarity (Map de-dupe, decorate-sort-undecorate or equal),
  debounce with cancel, path-style `setData` updates.
- No hard-coding to the catalog/verifier data; works on unseen inputs.
- Readable code, comments explaining each optimisation.

The verifier (`verifier/verify.js`) is behavioural: it drives the public
API and the page under mocked `Page`/`wx`, counts `setData` calls/bytes,
and accepts any implementation meeting the contract (see the alternative
implementation log in `verification/`).
