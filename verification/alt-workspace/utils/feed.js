// Independently written alternative implementation (plain-object index,
// key-array sort). Must pass the same verifier: behaviour, not shape.
function scoreOf(item, now) {
  const age = (now - item.updatedAt) / 3600000;
  const recency = age < 0 ? 100 : Math.max(0, 100 - age);
  return Math.round((item.likes * 2 + item.comments * 5 + recency) * 100) / 100;
}
function buildFeed(items, opts) {
  const o = opts || {}, now = o.now == null ? Date.now() : o.now;
  const q = (o.query || '').trim().toLowerCase(), cat = o.category || 'all', sort = o.sort || 'hot';
  const best = Object.create(null);
  items.forEach(it => {
    const cur = best[it.id];
    if (!cur || it.updatedAt > cur.updatedAt || (it.updatedAt === cur.updatedAt && it.likes > cur.likes)) best[it.id] = it;
  });
  const rows = Object.keys(best).map(k => best[k]).filter(it =>
    (cat === 'all' || it.category === cat) &&
    (!q || (it.title + ' ' + (it.tags || []).join(' ')).toLowerCase().includes(q)));
  const key = it => sort === 'new' ? [-it.updatedAt, it.id]
    : sort === 'likes' ? [-it.likes, -it.updatedAt, it.id]
    : [-scoreOf(it, now), -it.updatedAt, it.id];
  rows.sort((a, b) => { const ka = key(a), kb = key(b);
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i]; return 0; });
  return rows.map(it => ({ id: it.id, title: it.title, category: it.category,
    score: scoreOf(it, now), likes: it.likes, comments: it.comments,
    updatedAt: it.updatedAt, cover: it.cover, liked: !!it.liked }));
}
function getWindow(list, start, size) {
  const s = Math.max(0, Math.min(start || 0, list.length));
  return list.slice(s, s + Math.max(0, size || 0));
}
function toggleLike(list, id) {
  let index = -1; const next = list.map((x, i) => { if (x.id === id) index = i; return x; });
  if (index === -1) return { list: next, patch: {}, index: -1 };
  const row = Object.assign({}, list[index], { liked: !list[index].liked });
  row.likes = list[index].likes + (row.liked ? 1 : -1); next[index] = row;
  const patch = {}; patch['list[' + index + '].liked'] = row.liked;
  patch['list[' + index + '].likes'] = row.likes;
  return { list: next, patch, index };
}
function createDebouncer(fn, wait, scheduler) {
  const sch = scheduler || { setTimeout, clearTimeout }; let t = null, args = null;
  const d = function () { args = [].slice.call(arguments);
    if (t) sch.clearTimeout(t); t = sch.setTimeout(() => { t = null; fn.apply(null, args); }, wait); };
  d.cancel = () => { if (t) sch.clearTimeout(t); t = null; }; return d;
}
module.exports = { buildFeed, getWindow, toggleLike, createDebouncer, scoreOf };
