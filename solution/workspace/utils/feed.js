// Reference solution.
// - De-duplication with a Map: O(n) instead of O(n^2).
// - Search text and score computed once per surviving row
//   (decorate-sort-undecorate), never inside the comparator.
// - Slim view-models only: description/rawPayload/tags never leave here,
//   so setData payloads stay small.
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
  const byId = new Map();
  for (const item of items) {
    const cur = byId.get(item.id);
    if (!cur || item.updatedAt > cur.updatedAt ||
        (item.updatedAt === cur.updatedAt && item.likes > cur.likes)) byId.set(item.id, item);
  }
  const decorated = [];
  for (const item of byId.values()) {
    if (category !== 'all' && item.category !== category) continue;
    if (query) {
      const hay = (item.title + ' ' + (item.tags || []).join(' ')).toLowerCase();
      if (hay.indexOf(query) === -1) continue;
    }
    decorated.push({ item, score: scoreOf(item, now) });
  }
  decorated.sort((x, y) => {
    const a = x.item, b = y.item;
    if (sort === 'new') return b.updatedAt - a.updatedAt || a.id - b.id;
    if (sort === 'likes') return b.likes - a.likes || b.updatedAt - a.updatedAt || a.id - b.id;
    return y.score - x.score || b.updatedAt - a.updatedAt || a.id - b.id;
  });
  return decorated.map(({ item, score }) => ({
    id: item.id, title: item.title, category: item.category, score,
    likes: item.likes, comments: item.comments, updatedAt: item.updatedAt,
    cover: item.cover, liked: !!item.liked
  }));
}
function getWindow(list, start, size) {
  const s = Math.max(0, Math.min(start || 0, list.length));
  return list.slice(s, s + Math.max(0, size || 0));
}
function toggleLike(list, id) {
  const index = list.findIndex(x => x.id === id);
  if (index === -1) return { list: list.slice(), patch: {}, index: -1 };
  const row = Object.assign({}, list[index]);
  row.liked = !row.liked;
  row.likes += row.liked ? 1 : -1;
  const next = list.slice(); next[index] = row;
  const patch = {};
  patch['list[' + index + '].liked'] = row.liked;
  patch['list[' + index + '].likes'] = row.likes;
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
