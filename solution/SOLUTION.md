# Reference solution — root causes

1. **Adjacent slots clashed** — `overlaps` used closed intervals (`<=`).
   Fixed to half-open `[start, end)`: `aStart < bEnd && bStart < aEnd`.
2. **Double booking** — `reserve` never checked existing bookings. It now
   rejects seat overlap (`SEAT_TAKEN`) and per-user overlap on any seat
   (`USER_OVERLAP`) before creating anything, so failures are atomic.
   Only `confirmed`/`checked_in` bookings block; cancelled and no-show
   bookings release the seat.
3. **Any slot accepted** — `validateSlot` only checked `end > start`. It
   now enforces integer, 30-minute-aligned timestamps, 30min-4h duration,
   no past starts, and at most 7 days ahead, each with its own error code.
4. **Price truncation** — pricing floored whole hours (30 minutes cost 0)
   and floored the member price. It now bills per started half hour and
   rounds half up at both steps, in integer cents.
5. **Retries duplicated bookings** — every submit minted a new booking.
   `reserve` now replays the original booking for a repeated
   `clientRequestId`, and the page reuses one request id per unchanged
   form signature, so double taps and network retries are safe.
6. **Cancellation** — anyone could cancel anything, always for a full
   refund, repeatedly. Now owner-only, tiered refunds (>=24h full,
   >=4h half rounded half up, <4h none), repeat cancel returns the
   original refund, and cancelling at/after start or after check-in is
   refused.
7. **Check-in** — accepted at any time by anyone, even after cancelling.
   Now owner-only, window start-15min..start+30min inclusive, repeat
   check-in idempotent, late arrival marks `no_show` and frees the seat.
8. **Waitlist** — entries piled up for free seats and were never promoted.
   Joining now requires a taken seat and dedupes; cancellation clears
   expired entries and promotes the first entry that fits (seat free,
   user not busy elsewhere, slot not past), skipping incompatible
   entries without removing them.
