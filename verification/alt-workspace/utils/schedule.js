'use strict';
// Alternative implementation: integer arithmetic, different formulation.
const H = 1800000; // half hour in ms
exports.overlaps = (a, b, c, d) => Math.max(a, c) < Math.min(b, d);
exports.validateSlot = (start, end, now = Date.now()) => {
  const bad = !Number.isInteger(start) || !Number.isInteger(end) || end <= start ||
    start % H !== 0 || end % H !== 0;
  if (bad) throw new Error('INVALID_SLOT');
  if (end - start < H) throw new Error('SLOT_TOO_SHORT');
  if (end - start > 8 * H) throw new Error('SLOT_TOO_LONG');
  if (start < now) throw new Error('SLOT_IN_PAST');
  if (start - now > 7 * 86400000) throw new Error('SLOT_TOO_FAR');
  return true;
};
exports.priceCents = (start, end, rate, member = false) => {
  if (!Number.isInteger(rate) || rate < 0) throw new TypeError('INVALID_RATE');
  const units = Math.ceil((end - start) / H);
  let cents = Math.floor((units * rate + 1) / 2);
  if ((units * rate) % 2 === 0) cents = (units * rate) / 2;
  if (member) cents = Math.floor((cents * 8 + 5) / 10);
  return cents;
};
