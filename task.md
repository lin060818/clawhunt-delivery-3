# 任务：修复社区自习室微信小程序的座位预约缺陷

你接手了一个虚构社区自习室的微信小程序（`workspace/`）。用户反馈了一串
问题，店主已经把**正确行为**写死在下面的契约里。你的工作是修好代码，
让它满足契约；不要改契约，不要删功能。金额一律用**整数分**，时间一律用
**毫秒时间戳**。

## 用户反馈的症状

1. 上一个人订到 12:00，我订 12:00 开始的座位却被说冲突。
2. 同一个座位同一时间能被两个人订上；同一个人同一时间能订两个座位。
3. 过去的时间、八天后的时间、一订订五个小时、不对齐半小时的时间都能订。
4. 订半小时按 0 小时收费，会员价总是少算几分。
5. 连点两次预约、断网重试，会生成两个订单。
6. 提前一天多取消只退一部分、临开始取消却全退；别人能取消我的订单，
   重复取消还能重复退。
7. 提前一小时就能签到，迟到一小时也能签到，取消了的订单还能签到。
8. 座位明明空着也能排候补；有人取消后候补的人没被顶上，或者顶上了
   一个同一时间已经有别的预约的人。

## 公开 API 契约（verifier 只依赖这些）

`utils/schedule.js` 导出 `overlaps, validateSlot, priceCents`：

- `overlaps(aStart, aEnd, bStart, bEnd)`：半开区间 `[start, end)`，
  首尾相接不算重叠。
- `validateSlot(start, end, now)`：起止必须是整数毫秒、按 30 分钟对齐、
  `end > start`，否则抛 `INVALID_SLOT`；时长不足 30 分钟抛
  `SLOT_TOO_SHORT`，超过 4 小时抛 `SLOT_TOO_LONG`；`start < now` 抛
  `SLOT_IN_PAST`；`start > now + 7 天` 抛 `SLOT_TOO_FAR`。合法返回 `true`。
- `priceCents(start, end, hourlyRateCents, isMember)`：按 30 分钟为一档
  向上取整计费，基础价四舍五入到分；会员再打八折、四舍五入到分。

`utils/booking.js` 导出 `createStore, reserve, cancelBooking, checkIn,
joinWaitlist, listBookings, isSeatAvailable`：

- `reserve(store, req, now)`，`req = {seatId, userId, start, end,
  clientRequestId, isMember}`。缺 `clientRequestId` 抛
  `MISSING_REQUEST_ID`；**幂等**：相同 `clientRequestId` 重复提交直接
  返回原订单，不新建、不改原订单。空 `userId` 抛 `INVALID_USER`，
  座位不存在抛 `SEAT_NOT_FOUND`，时段先过 `validateSlot`。同一座位
  与 `confirmed`/`checked_in` 订单重叠抛 `SEAT_TAKEN`；同一用户在
  任何座位有重叠的此类订单抛 `USER_OVERLAP`。任何失败都不产生订单。
  成功返回 `{id, clientRequestId, seatId, userId, start, end, priceCents,
  status:'confirmed', createdAt, refundCents:0}`，价格与 `priceCents` 一致。
- `cancelBooking(store, bookingId, userId, now)`：订单不存在抛
  `BOOKING_NOT_FOUND`，非本人抛 `NOT_OWNER` 且订单不变；已取消的
  重复取消直接返回原退款额（幂等）；已签到抛 `ALREADY_CHECKED_IN`；
  `now >= start` 抛 `TOO_LATE_TO_CANCEL`。退款：提前 >=24 小时全退，
  >=4 小时退一半（四舍五入到分），不足 4 小时不退。取消后释放座位，
  并按候补顺序把第一个**能顶上**的人转成正式订单（座位已空、本人
  同时间无其他订单、时段未过；顶不上的跳过但保留其候补位置，过期
  候补清除）。返回 `{booking, refundCents, promoted}`，`promoted` 是
  新订单或 `null`。
- `checkIn(store, bookingId, userId, now)`：不存在/非本人/已取消分别抛
  `BOOKING_NOT_FOUND` / `NOT_OWNER` / `BOOKING_CANCELLED`；已签到重复
  签到直接返回原订单。签到窗口 `[start-15分钟, start+30分钟]`（含
  两端）：太早抛 `TOO_EARLY`；太晚把订单标为 `no_show` 并抛
  `CHECKIN_CLOSED`，座位随之释放。
- `joinWaitlist(store, req, now)`：校验同 `reserve`（含
  `clientRequestId` 幂等）；座位其实空着抛 `SEAT_AVAILABLE`；同一
  用户同一座位同一时段重复排队返回已有候补条目。
- `listBookings(store, userId?)`：按开始时间排序返回订单**副本**，
  传 `userId` 只看本人的。
- `isSeatAvailable(store, seatId, start, end)`：座位不存在抛
  `SEAT_NOT_FOUND`；无重叠的 `confirmed`/`checked_in` 订单时为 `true`。

`pages/booking/booking.js`：`data` 含 `seats, bookings, form,
lastBooking, submitting, message`；处理函数 `onLoad, onFormInput,
onReserve, onCancel, onCheckIn` 与 WXML 绑定一致。同一表单连点提交
只能生成一个订单（复用同一 `clientRequestId`）。

## 约束

- 只用小程序原生写法与 Node 内置能力，不引入第三方依赖。
- 不得写死 verifier 的数据或针对测试用例特判；换一组座位/用户/时段
  也必须正确。
- 保留已有页面结构与功能，修缺陷而不是绕过功能。
