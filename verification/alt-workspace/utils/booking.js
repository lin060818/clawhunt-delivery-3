'use strict';
// Alternative implementation: Map-indexed store, different internal shape.
const { overlaps, validateSlot, priceCents } = require('./schedule');
const live = (b) => b.status === 'confirmed' || b.status === 'checked_in';

function createStore(seats) {
  return {
    seatMap: new Map((seats || []).map((s) => [s.id, { ...s }])),
    all: [], queue: [], n: 0, wn: 0,
  };
}
function seatOf(store, id) {
  const s = store.seatMap.get(id);
  if (!s) throw new Error('SEAT_NOT_FOUND');
  return s;
}
function clash(store, pred, start, end) {
  return store.all.some((b) => live(b) && pred(b) && overlaps(start, end, b.start, b.end));
}
function insert(store, seat, r, now) {
  const b = {
    id: `bk-${++store.n}`, clientRequestId: r.clientRequestId, seatId: seat.id,
    userId: r.userId, start: r.start, end: r.end,
    priceCents: priceCents(r.start, r.end, seat.hourlyRateCents, !!r.isMember),
    status: 'confirmed', createdAt: now, refundCents: 0,
  };
  store.all.push(b);
  return b;
}
function precheck(store, r, now) {
  if (typeof r.userId !== 'string' || !r.userId.trim()) throw new Error('INVALID_USER');
  const seat = seatOf(store, r.seatId);
  validateSlot(r.start, r.end, now);
  return seat;
}
function reserve(store, r = {}, now = Date.now()) {
  if (!r.clientRequestId) throw new Error('MISSING_REQUEST_ID');
  const seen = store.all.find((b) => b.clientRequestId === r.clientRequestId);
  if (seen) return seen;
  const seat = precheck(store, r, now);
  if (clash(store, (b) => b.seatId === seat.id, r.start, r.end)) throw new Error('SEAT_TAKEN');
  if (clash(store, (b) => b.userId === r.userId, r.start, r.end)) throw new Error('USER_OVERLAP');
  return insert(store, seat, r, now);
}
function joinWaitlist(store, r = {}, now = Date.now()) {
  if (!r.clientRequestId) throw new Error('MISSING_REQUEST_ID');
  const seen = store.queue.find((w) => w.clientRequestId === r.clientRequestId);
  if (seen) return seen;
  const seat = precheck(store, r, now);
  const dup = store.queue.find((w) => w.userId === r.userId && w.seatId === seat.id &&
    w.start === r.start && w.end === r.end);
  if (dup) return dup;
  if (!clash(store, (b) => b.seatId === seat.id, r.start, r.end)) throw new Error('SEAT_AVAILABLE');
  const w = {
    id: `wl-${++store.wn}`, clientRequestId: r.clientRequestId, seatId: seat.id,
    userId: r.userId, start: r.start, end: r.end, isMember: !!r.isMember, createdAt: now,
  };
  store.queue.push(w);
  return w;
}
function cancelBooking(store, id, userId, now = Date.now()) {
  const b = store.all.find((x) => x.id === id);
  if (!b) throw new Error('BOOKING_NOT_FOUND');
  if (b.userId !== userId) throw new Error('NOT_OWNER');
  if (b.status === 'cancelled') return { booking: b, refundCents: b.refundCents, promoted: null };
  if (b.status === 'checked_in') throw new Error('ALREADY_CHECKED_IN');
  if (now >= b.start) throw new Error('TOO_LATE_TO_CANCEL');
  const leadH = (b.start - now) / 3600000;
  if (leadH >= 24) b.refundCents = b.priceCents;
  else if (leadH >= 4) b.refundCents = b.priceCents % 2 ? (b.priceCents + 1) / 2 : b.priceCents / 2;
  else b.refundCents = 0;
  b.status = 'cancelled';
  b.cancelledAt = now;
  store.queue = store.queue.filter((w) => w.end > now);
  let promoted = null;
  for (const w of [...store.queue]) {
    if (w.seatId !== b.seatId || w.start < now) continue;
    if (!overlaps(w.start, w.end, b.start, b.end)) continue;
    if (clash(store, (x) => x.seatId === w.seatId, w.start, w.end)) continue;
    if (clash(store, (x) => x.userId === w.userId, w.start, w.end)) continue;
    store.queue.splice(store.queue.indexOf(w), 1);
    promoted = insert(store, seatOf(store, w.seatId), w, now);
    break;
  }
  return { booking: b, refundCents: b.refundCents, promoted };
}
function checkIn(store, id, userId, now = Date.now()) {
  const b = store.all.find((x) => x.id === id);
  if (!b) throw new Error('BOOKING_NOT_FOUND');
  if (b.userId !== userId) throw new Error('NOT_OWNER');
  if (b.status === 'cancelled') throw new Error('BOOKING_CANCELLED');
  if (b.status === 'checked_in') return b;
  if (now < b.start - 900000) throw new Error('TOO_EARLY');
  if (now > b.start + 1800000) { b.status = 'no_show'; throw new Error('CHECKIN_CLOSED'); }
  b.status = 'checked_in';
  b.checkedInAt = now;
  return b;
}
function listBookings(store, userId) {
  return store.all
    .filter((b) => !userId || b.userId === userId)
    .map((b) => ({ ...b }))
    .sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
}
function isSeatAvailable(store, seatId, start, end) {
  seatOf(store, seatId);
  return !clash(store, (b) => b.seatId === seatId, start, end);
}
module.exports = { createStore, reserve, cancelBooking, checkIn, joinWaitlist, listBookings, isSeatAvailable };
