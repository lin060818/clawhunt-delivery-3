# WeChat Mini Program Performance-Optimisation Task — Community Feed

One complete, self-contained **performance-optimisation task** for a WeChat
mini program （微信小程序 · 性能优化 · 困难）, built from scratch for AI
training/evaluation data collection. Everything is original and fictional:
no real user, item, credential or production data. The scenario: a
3,000-item feed that is correct but janky — megabyte `setData` payloads,
O(n^2) de-duplication, scores recomputed inside the sort comparator,
un-debounced search, full-list re-sends on every like.

## Contents

| Path | What it is |
| --- | --- |
| `task.md` | Candidate-facing task statement: symptoms, public API contract, performance budgets |
| `workspace/` | Initial mini program (correct but slow/heavy): app, feed page, `utils/feed.js`, deterministic catalog |
| `solution/workspace/` | Reference solution: same program, optimised |
| `solution/SOLUTION.md` | Root-cause write-up, one section per optimisation |
| `verifier/verify.js` | Dependency-free Node verifier (behavioural + payload/byte budgets + speed) |
| `RUBRIC.md` | Rubric + blocking criteria for human/LLM grading |
| `verification/` | Real run logs (initial fails, reference passes, alternative passes) and the alternative workspace |
| `SOURCE_AND_LICENSE.md` | Provenance and licence for training/eval use and adaptation |

## Run it (no WeChat DevTools, no install step)

Requires Node >= 18 only; there are no dependencies to install.

```bash
node verifier/verify.js workspace            # initial code: fails, exit 1
node verifier/verify.js solution/workspace   # reference solution: all pass, exit 0
node verifier/verify.js verification/alt-workspace  # alternative implementation: all pass
```

The verifier drives the public API from `task.md` against an independent
brute-force oracle on seeded random data, simulates the feed page under
mocked `Page`/`wx` globals while counting `setData` calls and payload
bytes, and times `buildFeed` on 20,000 items. To grade a candidate, point
the verifier at their optimised workspace directory.

## Acceptance mapping

1. Complete task (statement + initial workspace + reference + verifier) — see table above.
2. Environment starts independently and reproduces stably — plain Node, zero dependencies, deterministic catalog and fixed timestamps.
3. Verifier independently designed, covers function + regression + correctness + performance/interaction (payload bytes, debounce, windowing, speed) — `verifier/verify.js`, `RUBRIC.md`.
4. Incomplete optimisations fail (initial workspace fails the slim-row, payload, debounce and speed checks) and different correct implementations pass (alternative workspace log).
5. Source and licence statement — `SOURCE_AND_LICENSE.md`.
