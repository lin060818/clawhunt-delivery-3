// Initial implementation: functionally correct, but slow and heavy.
// Problems: O(n^2) de-duplication, score recomputed inside the sort
// comparator, search text rebuilt for every item on every call, and the
// returned rows still carry description/rawPayload (huge setData payloads).
function scoreOf(item, now) {
  const ageHours = (now - item.updatedAt) / 3600000;
  const recency = ageHours < 0 ? 100 : Math.max(0, 100 - ageHours);
  return Math.round((item.likes * 2 + item.comments * 5 + recency) * 100) / 100;
}
function buildFeed(items, opts) {
  const o = opts || {};
  const query = (o.query || '').trim().toLowerCase();
  const category = o.category || 'all';
  const sort = o.sort || 'hot';
  const now = o.now == null ? Date.now() : o.now;
  const deduped = [];
  for (const item of items) {
    const idx = deduped.findIndex(x => x.id === item.id); // O(n^2)
    if (idx === -1) { deduped.push(item); continue; }
    const cur = deduped[idx];
    if (item.updatedAt > cur.updatedAt ||
        (item.updatedAt === cur.updatedAt && item.likes > cur.likes)) deduped[idx] = item;
  }
  let rows = deduped.filter(item => {
    if (category !== 'all' && item.category !== category) return false;
    if (!query) return true;
    const hay = (item.title + ' ' + (item.tags || []).join(' ')).toLowerCase();
    return hay.indexOf(query) !== -1;
  });
  rows = rows.slice().sort((a, b) => {
    if (sort === 'new') return b.updatedAt - a.updatedAt || a.id - b.id;
    if (sort === 'likes') return b.likes - a.likes || b.updatedAt - a.updatedAt || a.id - b.id;
    return scoreOf(b, now) - scoreOf(a, now) || b.updatedAt - a.updatedAt || a.id - b.id;
  });
  // Heavy rows: everything, including description and rawPayload.
  return rows.map(item => Object.assign({}, item, { score: scoreOf(item, now) }));
}
function getWindow(list, start, size) {
  const s = Math.max(0, Math.min(start || 0, list.length));
  return list.slice(s, s + Math.max(0, size || 0));
}
function toggleLike(list, id) {
  const index = list.findIndex(x => x.id === id);
  if (index === -1) return { list: list.slice(), patch: {}, index: -1 };
  const next = list.map(x => Object.assign({}, x));
  next[index].liked = !next[index].liked;
  next[index].likes += next[index].liked ? 1 : -1;
  const patch = {};
  patch['list[' + index + '].liked'] = next[index].liked;
  patch['list[' + index + '].likes'] = next[index].likes;
  return { list: next, patch, index };
}
function createDebouncer(fn, wait, scheduler) {
  const sch = scheduler || { setTimeout, clearTimeout };
  let timer = null, lastArgs = null;
  function debounced() {
    lastArgs = Array.prototype.slice.call(arguments);
    if (timer) sch.clearTimeout(timer);
    timer = sch.setTimeout(() => { timer = null; fn.apply(null, lastArgs); }, wait);
  }
  debounced.cancel = () => { if (timer) sch.clearTimeout(timer); timer = null; };
  return debounced;
}
module.exports = { buildFeed, getWindow, toggleLike, createDebouncer, scoreOf };
