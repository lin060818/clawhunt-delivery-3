'use strict';
const seats = require('../../data/seats');
const booking = require('../../utils/booking');

Page({
  data: {
    seats: [],
    bookings: [],
    form: { seatId: 'A1', userId: 'demo-user', start: 0, end: 0, isMember: false },
    lastBooking: null,
    submitting: false,
    message: '',
  },
  onLoad() {
    this._store = booking.createStore(seats);
    this._requestSeq = 0;
    this.setData({ seats, bookings: [] });
  },
  _refresh(extra) {
    this.setData({ bookings: booking.listBookings(this._store), ...(extra || {}) });
  },
  onFormInput(e) {
    const field = e.currentTarget.dataset.field;
    let value = e.detail.value;
    if (field === 'start' || field === 'end') value = Number(value);
    this.setData({ form: { ...this.data.form, [field]: value } });
  },
  onReserve() {
    if (this.data.submitting) return;
    const form = this.data.form;
    // Same form signature reuses one clientRequestId, so a double tap or a
    // network retry replays the original booking instead of creating two.
    const signature = [form.seatId, form.userId, form.start, form.end, form.isMember].join('|');
    if (signature !== this._signature) {
      this._signature = signature;
      this._requestId = `page-req-${++this._requestSeq}`;
    }
    this.setData({ submitting: true });
    try {
      const made = booking.reserve(this._store, { ...form, clientRequestId: this._requestId });
      this._refresh({ lastBooking: made, message: '预约成功' });
    } catch (err) {
      this.setData({ message: err.message });
    } finally {
      this.setData({ submitting: false });
    }
  },
  onCancel(e) {
    try {
      const result = booking.cancelBooking(this._store, e.currentTarget.dataset.id, this.data.form.userId);
      this._signature = null;
      this._refresh({ message: `已取消，退款 ${result.refundCents} 分` });
    } catch (err) {
      this.setData({ message: err.message });
    }
  },
  onCheckIn(e) {
    try {
      booking.checkIn(this._store, e.currentTarget.dataset.id, this.data.form.userId);
      this._refresh({ message: '签到成功' });
    } catch (err) {
      this.setData({ message: err.message });
    }
  },
});
