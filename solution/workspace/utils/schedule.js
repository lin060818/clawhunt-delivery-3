'use strict';
const MIN = 60 * 1000;
const HALF_HOUR = 30 * MIN;
const DAY = 24 * 60 * MIN;

function overlaps(aStart, aEnd, bStart, bEnd) {
  // Half-open intervals [start, end): back-to-back bookings do not clash.
  return aStart < bEnd && bStart < aEnd;
}

function validateSlot(start, end, now = Date.now()) {
  if (!Number.isInteger(start) || !Number.isInteger(end) || end <= start) {
    throw new Error('INVALID_SLOT');
  }
  if (start % HALF_HOUR !== 0 || end % HALF_HOUR !== 0) {
    throw new Error('INVALID_SLOT');
  }
  if (end - start < HALF_HOUR) throw new Error('SLOT_TOO_SHORT');
  if (end - start > 4 * 60 * MIN) throw new Error('SLOT_TOO_LONG');
  if (start < now) throw new Error('SLOT_IN_PAST');
  if (start > now + 7 * DAY) throw new Error('SLOT_TOO_FAR');
  return true;
}

function priceCents(start, end, hourlyRateCents, isMember = false) {
  if (!Number.isInteger(hourlyRateCents) || hourlyRateCents < 0) {
    throw new TypeError('INVALID_RATE');
  }
  const units = Math.ceil((end - start) / HALF_HOUR);
  const base = Math.round((units * hourlyRateCents) / 2);
  return isMember ? Math.round((base * 80) / 100) : base;
}

module.exports = { overlaps, validateSlot, priceCents };
