'use strict';
const { overlaps, validateSlot, priceCents } = require('./schedule');

function createStore(seats) {
  return { seats: (seats || []).map((s) => ({ ...s })), bookings: [], waitlist: [], seq: 1, waitSeq: 1 };
}

function findSeat(store, seatId) {
  const seat = store.seats.find((s) => s.id === seatId);
  if (!seat) throw new Error('SEAT_NOT_FOUND');
  return seat;
}

function isSeatAvailable(store, seatId, start, end) {
  findSeat(store, seatId);
  return !store.bookings.some(
    (b) => b.seatId === seatId && b.status !== 'cancelled' && overlaps(start, end, b.start, b.end)
  );
}

function reserve(store, req = {}, now = Date.now()) {
  const seat = findSeat(store, req.seatId);
  validateSlot(req.start, req.end, now);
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

function joinWaitlist(store, req = {}, now = Date.now()) {
  const seat = findSeat(store, req.seatId);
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

function cancelBooking(store, bookingId, userId, now = Date.now()) {
  const booking = store.bookings.find((b) => b.id === bookingId);
  if (!booking) throw new Error('BOOKING_NOT_FOUND');
  booking.status = 'cancelled';
  booking.refundCents = booking.priceCents;
  booking.cancelledAt = now;
  return { booking, refundCents: booking.refundCents, promoted: null };
}

function checkIn(store, bookingId, userId, now = Date.now()) {
  const booking = store.bookings.find((b) => b.id === bookingId);
  if (!booking) throw new Error('BOOKING_NOT_FOUND');
  booking.status = 'checked_in';
  booking.checkedInAt = now;
  return booking;
}

function listBookings(store, userId) {
  return store.bookings.filter((b) => !userId || b.userId === userId).map((b) => ({ ...b }));
}

module.exports = {
  createStore, reserve, cancelBooking, checkIn, joinWaitlist,
  listBookings, isSeatAvailable,
};
