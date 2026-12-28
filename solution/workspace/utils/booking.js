'use strict';
const { overlaps, validateSlot, priceCents } = require('./schedule');

const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const BLOCKING = new Set(['confirmed', 'checked_in']);

function createStore(seats) {
  return {
    seats: (seats || []).map((s) => ({ ...s })),
    bookings: [],
    waitlist: [],
    seq: 1,
    waitSeq: 1,
  };
}

function findSeat(store, seatId) {
  const seat = store.seats.find((s) => s.id === seatId);
  if (!seat) throw new Error('SEAT_NOT_FOUND');
  return seat;
}

function checkUser(userId) {
  if (typeof userId !== 'string' || !userId.trim()) throw new Error('INVALID_USER');
}

function seatTaken(store, seatId, start, end) {
  return store.bookings.some(
    (b) => b.seatId === seatId && BLOCKING.has(b.status) && overlaps(start, end, b.start, b.end)
  );
}

function userBusy(store, userId, start, end) {
  return store.bookings.some(
    (b) => b.userId === userId && BLOCKING.has(b.status) && overlaps(start, end, b.start, b.end)
  );
}

function isSeatAvailable(store, seatId, start, end) {
  findSeat(store, seatId);
  return !seatTaken(store, seatId, start, end);
}

function makeBooking(store, seat, req, now) {
  const booking = {
    id: `bk-${store.seq++}`,
    clientRequestId: req.clientRequestId,
    seatId: seat.id,
    userId: req.userId,
    start: req.start,
    end: req.end,
    priceCents: priceCents(req.start, req.end, seat.hourlyRateCents, !!req.isMember),
    status: 'confirmed',
    createdAt: now,
    refundCents: 0,
  };
  store.bookings.push(booking);
  return booking;
}

function reserve(store, req = {}, now = Date.now()) {
  if (!req.clientRequestId) throw new Error('MISSING_REQUEST_ID');
  const existing = store.bookings.find((b) => b.clientRequestId === req.clientRequestId);
  if (existing) return existing;
  checkUser(req.userId);
  const seat = findSeat(store, req.seatId);
  validateSlot(req.start, req.end, now);
  if (seatTaken(store, seat.id, req.start, req.end)) throw new Error('SEAT_TAKEN');
  if (userBusy(store, req.userId, req.start, req.end)) throw new Error('USER_OVERLAP');
  return makeBooking(store, seat, req, now);
}

function joinWaitlist(store, req = {}, now = Date.now()) {
  if (!req.clientRequestId) throw new Error('MISSING_REQUEST_ID');
  const existing = store.waitlist.find((w) => w.clientRequestId === req.clientRequestId);
  if (existing) return existing;
  checkUser(req.userId);
  const seat = findSeat(store, req.seatId);
  validateSlot(req.start, req.end, now);
  const duplicate = store.waitlist.find(
    (w) => w.userId === req.userId && w.seatId === seat.id && w.start === req.start && w.end === req.end
  );
  if (duplicate) return duplicate;
  if (!seatTaken(store, seat.id, req.start, req.end)) throw new Error('SEAT_AVAILABLE');
  const entry = {
    id: `wl-${store.waitSeq++}`,
    clientRequestId: req.clientRequestId,
    seatId: seat.id,
    userId: req.userId,
    start: req.start,
    end: req.end,
    isMember: !!req.isMember,
    createdAt: now,
  };
  store.waitlist.push(entry);
  return entry;
}

function promoteWaitlist(store, freed, now) {
  // Drop expired entries, then promote the first entry that now fits.
  store.waitlist = store.waitlist.filter((w) => w.end > now);
  for (let i = 0; i < store.waitlist.length; i++) {
    const w = store.waitlist[i];
    if (w.seatId !== freed.seatId) continue;
    if (!overlaps(w.start, w.end, freed.start, freed.end)) continue;
    if (w.start < now) continue;
    if (seatTaken(store, w.seatId, w.start, w.end)) continue;
    if (userBusy(store, w.userId, w.start, w.end)) continue; // skip, keep place
    const seat = findSeat(store, w.seatId);
    store.waitlist.splice(i, 1);
    return makeBooking(store, seat, w, now);
  }
  return null;
}

function cancelBooking(store, bookingId, userId, now = Date.now()) {
  const booking = store.bookings.find((b) => b.id === bookingId);
  if (!booking) throw new Error('BOOKING_NOT_FOUND');
  if (booking.userId !== userId) throw new Error('NOT_OWNER');
  if (booking.status === 'cancelled') {
    return { booking, refundCents: booking.refundCents, promoted: null };
  }
  if (booking.status === 'checked_in') throw new Error('ALREADY_CHECKED_IN');
  if (now >= booking.start) throw new Error('TOO_LATE_TO_CANCEL');
  const lead = booking.start - now;
  const refundCents =
    lead >= 24 * HOUR ? booking.priceCents
    : lead >= 4 * HOUR ? Math.round(booking.priceCents / 2)
    : 0;
  booking.status = 'cancelled';
  booking.refundCents = refundCents;
  booking.cancelledAt = now;
  const promoted = promoteWaitlist(store, booking, now);
  return { booking, refundCents, promoted };
}

function checkIn(store, bookingId, userId, now = Date.now()) {
  const booking = store.bookings.find((b) => b.id === bookingId);
  if (!booking) throw new Error('BOOKING_NOT_FOUND');
  if (booking.userId !== userId) throw new Error('NOT_OWNER');
  if (booking.status === 'cancelled') throw new Error('BOOKING_CANCELLED');
  if (booking.status === 'checked_in') return booking;
  if (now < booking.start - 15 * MIN) throw new Error('TOO_EARLY');
  if (now > booking.start + 30 * MIN) {
    booking.status = 'no_show';
    throw new Error('CHECKIN_CLOSED');
  }
  booking.status = 'checked_in';
  booking.checkedInAt = now;
  return booking;
}

function listBookings(store, userId) {
  return store.bookings
    .filter((b) => !userId || b.userId === userId)
    .slice()
    .sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : 1))
    .map((b) => ({ ...b }));
}

module.exports = {
  createStore, reserve, cancelBooking, checkIn, joinWaitlist,
  listBookings, isSeatAvailable,
};
