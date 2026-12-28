'use strict';
const MIN = 60 * 1000;

function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart <= bEnd && bStart <= aEnd;
}

function validateSlot(start, end, now = Date.now()) {
  if (end <= start) throw new Error('INVALID_SLOT');
  return true;
}

function priceCents(start, end, hourlyRateCents, isMember = false) {
  const hours = Math.floor((end - start) / (60 * MIN));
  let price = hours * hourlyRateCents;
  if (isMember) price = Math.floor(price * 0.8);
  return price;
}

module.exports = { overlaps, validateSlot, priceCents };
