# WeChat Mini Program Bug-Fix Task — Community Study-Room Seat Booking

One complete, self-contained **bug-fix task** for a WeChat mini program
(微信小程序 · 缺陷修复 · 中等), built from scratch for AI training/evaluation
data collection. Everything is original and fictional: no real venue, seat,
customer, credential or production data. This task is a distinct scenario
from any cart/checkout task: time-slot overlap, booking idempotency,
tiered cancellation refunds, check-in windows and waitlist promotion.

## Contents

| Path | What it is |
| --- | --- |
| `task.md` | Candidate-facing task statement: symptoms, public API contract, rules |
| `workspace/` | Initial mini program with the bugs in place (app, booking page, utils, seats) |
| `solution/workspace/` | Reference solution: same mini program with every bug fixed |
| `solution/SOLUTION.md` | Root-cause write-up, one section per defect |
| `verifier/verify.js` | Dependency-free Node verifier (behavioural, 31 checks) |
| `RUBRIC.md` | Rubric + blocking criteria for human/LLM grading |
| `verification/` | Real run logs: initial workspace fails, reference passes, an independently-written alternative implementation also passes |
| `SOURCE_AND_LICENSE.md` | Provenance and licence for training/eval use and adaptation |

## Run it (no WeChat DevTools, no install step)

Requires Node >= 18 only; there are no dependencies to install.

```bash
node verifier/verify.js workspace            # initial buggy code: fails, exit 1
node verifier/verify.js solution/workspace   # reference solution: 31 passed, exit 0
```

The verifier drives the public API from `task.md` with varied data and
fixed timestamps, and also simulates the booking page under mocked
`Page`/`wx` globals, so page wiring and double-tap behaviour are checked
without DevTools. To grade a candidate, point the verifier at their fixed
workspace directory.

## Acceptance mapping

1. Complete task (statement + initial workspace + reference + verifier) — see table above.
2. Environment starts independently and reproduces stably — plain Node, zero dependencies, deterministic timestamps in the verifier.
3. Verifier independently designed, covers function + regression + correctness + interaction (page simulation) + performance sanity — `verifier/verify.js`, `RUBRIC.md`.
4. Incomplete fixes fail (initial workspace fails most checks; each defect has a dedicated check) and different correct implementations pass (see `verification/alt-workspace/` log).
5. Source and licence statement — `SOURCE_AND_LICENSE.md`.
