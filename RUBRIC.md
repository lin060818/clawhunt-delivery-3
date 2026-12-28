# Rubric + Blocking Criteria

Score each dimension 0 (absent/wrong), 1 (partial), 2 (complete).
A submission must also clear every blocking criterion.

## Dimensions

1. **Slot rules** — half-open overlap (adjacent ok), 30-minute alignment,
   30min-4h duration, no past slots, max 7 days ahead, exact error codes.
2. **Double-booking guards** — seat overlap and per-user overlap rejected
   atomically; cancelled/no-show bookings release the seat.
3. **Money math** — integer cents; per-half-hour proration and member
   discount both round half up; booking price equals schedule price.
4. **Idempotency & double-tap** — same `clientRequestId` replays the
   original booking; page double-tap creates one booking.
5. **Cancellation** — owner-only, tiered refunds (>=24h full, >=4h half
   rounded, <4h none), repeat cancel idempotent, no cancel after start.
6. **Check-in** — window start-15min..start+30min inclusive, repeat
   check-in idempotent, late check-in marks no-show and frees the seat.
7. **Waitlist** — only for taken seats, deduplicated, cancellation
   promotes the first compatible entry (skipping users busy elsewhere).
8. **Wiring & isolation** — WXML handlers all defined, app pages complete,
   `listBookings` sorted/filtered and returns copies.

## Blocking criteria (any one fails the submission)

- Verifier exits non-zero on the submitted workspace.
- Hard-coded answers, test-data special cases, or weakened/removed features.
- Floating-point money, silent clamping, or swallowed errors that hide failures.
- Real personal data, credentials, or third-party code without source + licence.
- New third-party dependencies.
