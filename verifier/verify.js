'use strict';
/* Dependency-free behavioural verifier. Usage: node verifier/verify.js <workspaceDir> */
const fs = require('fs');
const path = require('path');

const root = path.resolve(process.argv[2] || 'workspace');
const schedule = require(path.join(root, 'utils/schedule.js'));
const booking = require(path.join(root, 'utils/booking.js'));
const seats = require(path.join(root, 'data/seats.js'));

const HOUR = 3600 * 1000;
const MIN = 60 * 1000;
// Fixed, half-hour-aligned base time so runs are deterministic.
const NOW = Date.UTC(2027, 0, 4, 0, 0, 0);
const T = (h, m = 0) => NOW + h * HOUR + m * MIN;

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS ${name}`);
  } catch (err) {
    failed++;
    console.log(`FAIL ${name}: ${err.message}`);
  }
}
function eq(actual, expected, what) {
  if (actual !== expected) throw new Error(`${what || 'value'} expected ${expected}, got ${actual}`);
}
function throwsCode(fn, code) {
  try {
    fn();
  } catch (err) {
    if (err.message === code) return;
    throw new Error(`expected error ${code}, got ${err.message}`);
  }
  throw new Error(`expected error ${code}, but nothing was thrown`);
}
const fresh = () => booking.createStore(seats);
const req = (over) => ({
  seatId: 'A1', userId: 'u1', start: T(10), end: T(12),
  clientRequestId: 'r1', isMember: false, ...(over || {}),
});

check('adjacent slots do not overlap (half-open)', () => {
  eq(schedule.overlaps(T(10), T(12), T(12), T(13)), false, 'adjacent');
  eq(schedule.overlaps(T(10), T(12), T(11), T(13)), true, 'real overlap');
  eq(schedule.overlaps(T(10), T(12), T(8), T(10)), false, 'adjacent before');
});
check('back-to-back bookings on one seat both succeed', () => {
  const s = fresh();
  booking.reserve(s, req(), NOW);
  const b = booking.reserve(s, req({ userId: 'u2', start: T(12), end: T(13), clientRequestId: 'r2' }), NOW);
  eq(b.status, 'confirmed');
});
check('overlapping seat booking is rejected atomically', () => {
  const s = fresh();
  booking.reserve(s, req(), NOW);
  throwsCode(() => booking.reserve(s, req({ userId: 'u2', start: T(11), clientRequestId: 'r2' }), NOW), 'SEAT_TAKEN');
  eq(booking.listBookings(s).length, 1, 'booking count');
});
check('same user cannot hold overlapping bookings on different seats', () => {
  const s = fresh();
  booking.reserve(s, req(), NOW);
  throwsCode(() => booking.reserve(s, req({ seatId: 'A2', start: T(11), end: T(13), clientRequestId: 'r2' }), NOW), 'USER_OVERLAP');
});
check('same user adjacent bookings on different seats are fine', () => {
  const s = fresh();
  booking.reserve(s, req(), NOW);
  booking.reserve(s, req({ seatId: 'A2', start: T(12), end: T(13), clientRequestId: 'r2' }), NOW);
  eq(booking.listBookings(s, 'u1').length, 2);
});
check('slot in the past is rejected', () => {
  throwsCode(() => booking.reserve(fresh(), req({ start: T(-2), end: T(-1) }), NOW), 'SLOT_IN_PAST');
});
check('slot more than 7 days ahead is rejected', () => {
  const start = NOW + 8 * 24 * HOUR;
  throwsCode(() => booking.reserve(fresh(), req({ start, end: start + HOUR }), NOW), 'SLOT_TOO_FAR');
});
check('slot longer than 4 hours is rejected', () => {
  throwsCode(() => booking.reserve(fresh(), req({ end: T(15) }), NOW), 'SLOT_TOO_LONG');
});
check('non-aligned slot is rejected', () => {
  throwsCode(() => booking.reserve(fresh(), req({ start: T(10, 15) }), NOW), 'INVALID_SLOT');
});
check('end not after start is rejected', () => {
  throwsCode(() => booking.reserve(fresh(), req({ end: T(10) }), NOW), 'INVALID_SLOT');
});
check('unknown seat and blank user are rejected', () => {
  throwsCode(() => booking.reserve(fresh(), req({ seatId: 'ZZ' }), NOW), 'SEAT_NOT_FOUND');
  throwsCode(() => booking.reserve(fresh(), req({ userId: '  ' }), NOW), 'INVALID_USER');
});
check('missing clientRequestId is rejected', () => {
  throwsCode(() => booking.reserve(fresh(), req({ clientRequestId: '' }), NOW), 'MISSING_REQUEST_ID');
});
check('price prorates per half hour, rounding half up', () => {
  // B1 is 801 cents/hour: 30 min -> round(400.5) = 401; 90 min -> round(1201.5) = 1202.
  eq(schedule.priceCents(T(10), T(10, 30), 801, false), 401, 'half hour');
  eq(schedule.priceCents(T(10), T(11, 30), 801, false), 1202, 'ninety minutes');
  eq(schedule.priceCents(T(10), T(12), 600, false), 1200, 'two hours');
});
check('member price is 20% off, rounding half up', () => {
  eq(schedule.priceCents(T(10), T(10, 30), 801, true), 321, 'member half hour'); // round(401*0.8)=321
  eq(schedule.priceCents(T(10), T(12), 600, true), 960, 'member two hours');
});
check('booking price matches schedule price', () => {
  const b = booking.reserve(fresh(), req({ seatId: 'B1', end: T(10, 30), isMember: true }), NOW);
  eq(b.priceCents, 321);
});
check('idempotent retry returns original booking, no duplicate', () => {
  const s = fresh();
  const first = booking.reserve(s, req(), NOW);
  const again = booking.reserve(s, req({ seatId: 'A2', start: T(14), end: T(15) }), NOW);
  eq(again.id, first.id, 'same id');
  eq(booking.listBookings(s).length, 1, 'count');
});
check('cancel >=24h ahead refunds in full and frees the seat', () => {
  const s = fresh();
  const b = booking.reserve(s, req({ start: T(30), end: T(32) }), NOW);
  const r = booking.cancelBooking(s, b.id, 'u1', NOW);
  eq(r.refundCents, b.priceCents, 'full refund');
  eq(booking.isSeatAvailable(s, 'A1', T(30), T(32)), true, 'seat freed');
});
check('cancel 4-24h ahead refunds half, rounding half up', () => {
  const s = fresh();
  const b = booking.reserve(s, req({ seatId: 'B1', start: T(10), end: T(10, 30) }), NOW);
  eq(b.priceCents, 401);
  const r = booking.cancelBooking(s, b.id, 'u1', NOW);
  eq(r.refundCents, 201, 'half of 401 rounds to 201');
});
check('cancel under 4h ahead refunds nothing', () => {
  const s = fresh();
  const b = booking.reserve(s, req({ start: T(2), end: T(3) }), NOW);
  eq(booking.cancelBooking(s, b.id, 'u1', NOW).refundCents, 0);
});
check('only the owner can cancel; failed cancel changes nothing', () => {
  const s = fresh();
  const b = booking.reserve(s, req(), NOW);
  throwsCode(() => booking.cancelBooking(s, b.id, 'someone-else', NOW), 'NOT_OWNER');
  eq(booking.listBookings(s)[0].status, 'confirmed');
});
check('double cancel is idempotent and refunds once', () => {
  const s = fresh();
  const b = booking.reserve(s, req({ start: T(30), end: T(31) }), NOW);
  const first = booking.cancelBooking(s, b.id, 'u1', NOW);
  const second = booking.cancelBooking(s, b.id, 'u1', NOW);
  eq(second.refundCents, first.refundCents);
  eq(second.promoted, null);
});
check('cancel at or after start is refused', () => {
  const s = fresh();
  const b = booking.reserve(s, req(), NOW);
  throwsCode(() => booking.cancelBooking(s, b.id, 'u1', T(10)), 'TOO_LATE_TO_CANCEL');
});
check('check-in window is start-15min to start+30min inclusive', () => {
  const s = fresh();
  const b = booking.reserve(s, req(), NOW);
  throwsCode(() => booking.checkIn(s, b.id, 'u1', T(9, 44)), 'TOO_EARLY');
  eq(booking.checkIn(s, b.id, 'u1', T(9, 45)).status, 'checked_in');
  eq(booking.checkIn(s, b.id, 'u1', T(10, 5)).status, 'checked_in', 'repeat check-in idempotent');
});
check('late check-in marks no-show and frees later overlap', () => {
  const s = fresh();
  const b = booking.reserve(s, req(), NOW);
  throwsCode(() => booking.checkIn(s, b.id, 'u1', T(10, 31)), 'CHECKIN_CLOSED');
  eq(booking.listBookings(s)[0].status, 'no_show');
  eq(booking.isSeatAvailable(s, 'A1', T(11), T(12)), true, 'seat released');
});
check('cancelled booking cannot check in; stranger cannot check in', () => {
  const s = fresh();
  const b = booking.reserve(s, req(), NOW);
  throwsCode(() => booking.checkIn(s, b.id, 'other', T(10)), 'NOT_OWNER');
  booking.cancelBooking(s, b.id, 'u1', NOW);
  throwsCode(() => booking.checkIn(s, b.id, 'u1', T(10)), 'BOOKING_CANCELLED');
});
check('waitlist requires a taken seat and dedupes entries', () => {
  const s = fresh();
  throwsCode(() => booking.joinWaitlist(s, req({ userId: 'u2', clientRequestId: 'w1' }), NOW), 'SEAT_AVAILABLE');
  booking.reserve(s, req(), NOW);
  const w = booking.joinWaitlist(s, req({ userId: 'u2', clientRequestId: 'w1' }), NOW);
  const dup = booking.joinWaitlist(s, req({ userId: 'u2', clientRequestId: 'w2' }), NOW);
  eq(dup.id, w.id, 'duplicate waitlist entry');
});
check('cancellation promotes first compatible waitlist entry', () => {
  const s = fresh();
  const b = booking.reserve(s, req({ start: T(30), end: T(32) }), NOW);
  // u2 already holds an overlapping booking elsewhere, so u2 is skipped.
  booking.reserve(s, req({ seatId: 'A2', userId: 'u2', start: T(30), end: T(32), clientRequestId: 'r2' }), NOW);
  booking.joinWaitlist(s, req({ userId: 'u2', start: T(30), end: T(32), clientRequestId: 'w1' }), NOW);
  booking.joinWaitlist(s, req({ userId: 'u3', start: T(30), end: T(32), clientRequestId: 'w2', isMember: true }), NOW);
  const r = booking.cancelBooking(s, b.id, 'u1', NOW);
  if (!r.promoted) throw new Error('expected a promoted booking');
  eq(r.promoted.userId, 'u3', 'u2 skipped, u3 promoted');
  eq(r.promoted.priceCents, 960, 'member price applied on promotion');
  eq(r.promoted.status, 'confirmed');
});
check('listBookings filters by user, sorts, and returns copies', () => {
  const s = fresh();
  booking.reserve(s, req({ start: T(14), end: T(15), clientRequestId: 'r2' }), NOW);
  booking.reserve(s, req({ start: T(10), end: T(11) }), NOW);
  booking.reserve(s, req({ seatId: 'A2', userId: 'u2', start: T(10), end: T(11), clientRequestId: 'r3' }), NOW);
  const mine = booking.listBookings(s, 'u1');
  eq(mine.length, 2);
  eq(mine[0].start, T(10), 'sorted by start');
  mine[0].status = 'hacked';
  eq(booking.listBookings(s, 'u1')[0].status, 'confirmed', 'copy isolation');
});
check('page wiring: handlers exist and double tap makes one booking', () => {
  const wxml = fs.readFileSync(path.join(root, 'pages/booking/booking.wxml'), 'utf8');
  const handlers = [...wxml.matchAll(/bind(?:tap|input)="(\w+)"/g)].map((m) => m[1]);
  let pageDef = null;
  global.Page = (def) => { pageDef = def; };
  global.wx = {};
  delete require.cache[require.resolve(path.join(root, 'pages/booking/booking.js'))];
  require(path.join(root, 'pages/booking/booking.js'));
  for (const h of handlers) {
    if (typeof pageDef[h] !== 'function') throw new Error(`missing handler ${h}`);
  }
  const page = {
    ...pageDef,
    data: JSON.parse(JSON.stringify(pageDef.data)),
    setData(patch) { Object.assign(this.data, patch); },
  };
  page.onLoad();
  const start = Date.now() + 26 * HOUR;
  const aligned = Math.ceil(start / (30 * MIN)) * 30 * MIN;
  page.onFormInput({ currentTarget: { dataset: { field: 'start' } }, detail: { value: String(aligned) } });
  page.onFormInput({ currentTarget: { dataset: { field: 'end' } }, detail: { value: String(aligned + HOUR) } });
  page.onReserve();
  page.onReserve();
  const active = page.data.bookings.filter((b) => b.status === 'confirmed');
  eq(active.length, 1, 'double tap booking count');
  if (!page.data.lastBooking) throw new Error('lastBooking not set');
});
check('app.json lists the booking page and files exist', () => {
  const app = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8'));
  if (!app.pages.includes('pages/booking/booking')) throw new Error('page not registered');
  for (const ext of ['js', 'wxml', 'wxss', 'json']) {
    if (!fs.existsSync(path.join(root, `pages/booking/booking.${ext}`))) {
      throw new Error(`missing booking.${ext}`);
    }
  }
});
check('performance sanity: 2000 availability checks stay fast', () => {
  const s = fresh();
  for (let i = 0; i < 50; i++) {
    const start = T(10) + i * 3 * HOUR;
    if (start > NOW + 6 * 24 * HOUR) break;
    booking.reserve(s, req({ userId: `perf-${i}`, start, end: start + HOUR, clientRequestId: `p${i}` }), NOW);
  }
  const t0 = Date.now();
  for (let i = 0; i < 2000; i++) booking.isSeatAvailable(s, 'A1', T(10), T(11));
  if (Date.now() - t0 > 2000) throw new Error('availability checks too slow');
});

console.log(`\n${passed} passed, ${failed} failed (${passed + failed} checks)`);
process.exit(failed ? 1 : 0);
