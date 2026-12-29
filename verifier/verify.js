// Behavioural verifier: node verifier/verify.js <workspace-dir>
'use strict';
const path = require('path');
const ws = path.resolve(process.argv[2] || 'workspace');
const feed = require(path.join(ws, 'utils/feed.js'));
const catalog = require(path.join(ws, 'data/catalog.js'));
let pass = 0, fail = 0;
function check(name, cond, extra) {
  if (cond) { pass++; console.log('PASS ' + name); }
  else { fail++; console.log('FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}
function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
// Independent brute-force oracle
function oracle(items, o) {
  o = o || {}; const now = o.now, q = (o.query || '').trim().toLowerCase();
  const cat = o.category || 'all', sort = o.sort || 'hot';
  const best = {};
  for (const it of items) { const c = best[it.id];
    if (!c || it.updatedAt > c.updatedAt || (it.updatedAt === c.updatedAt && it.likes > c.likes)) best[it.id] = it; }
  let rows = Object.values(best).filter(it => (cat === 'all' || it.category === cat) &&
    (!q || (it.title + ' ' + (it.tags || []).join(' ')).toLowerCase().includes(q)));
  const score = it => { const age = (now - it.updatedAt) / 3600000;
    return Math.round((it.likes * 2 + it.comments * 5 + (age < 0 ? 100 : Math.max(0, 100 - age))) * 100) / 100; };
  rows.sort((a, b) => sort === 'new' ? b.updatedAt - a.updatedAt || a.id - b.id
    : sort === 'likes' ? b.likes - a.likes || b.updatedAt - a.updatedAt || a.id - b.id
    : score(b) - score(a) || b.updatedAt - a.updatedAt || a.id - b.id);
  return rows.map(it => ({ id: it.id, title: it.title, category: it.category, score: score(it),
    likes: it.likes, comments: it.comments, updatedAt: it.updatedAt, cover: it.cover, liked: !!it.liked }));
}
// Seeded random data
let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const NOW = catalog.NOW, cats = ['food', 'travel', 'tech'];
const rand = [];
for (let i = 0; i < 600; i++) rand.push({ id: Math.floor(rnd() * 400),
  title: 'Item ' + Math.floor(rnd() * 50) + (rnd() < 0.3 ? ' River' : ''),
  category: cats[Math.floor(rnd() * 3)], tags: [cats[Math.floor(rnd() * 3)], 'river'],
  likes: Math.floor(rnd() * 300), comments: Math.floor(rnd() * 50),
  updatedAt: NOW - Math.floor(rnd() * 300) * 3600000,
  cover: 'https://example.invalid/' + i + '.jpg', liked: rnd() < 0.2,
  description: 'heavy'.repeat(100), rawPayload: { blob: 'y'.repeat(300) } });
const snapshot = JSON.stringify(rand);
for (const opts of [{ now: NOW }, { now: NOW, sort: 'new' }, { now: NOW, sort: 'likes' },
    { now: NOW, category: 'food' }, { now: NOW, query: ' river ' }, { now: NOW, query: 'ITEM 7' },
    { now: NOW, category: 'tech', query: 'river', sort: 'likes' }, { now: NOW, query: 'no-such-thing' }]) {
  check('buildFeed matches oracle ' + JSON.stringify(opts),
    eq(feed.buildFeed(rand, opts), oracle(rand, opts)));
}
check('input not mutated', JSON.stringify(rand) === snapshot);
const rows = feed.buildFeed(catalog.items, { now: NOW });
check('catalog deduped to 2700', rows.length === 2700, 'got ' + rows.length);
const SLIM = ['category','comments','cover','id','liked','likes','score','title','updatedAt'];
check('rows are slim view-models', rows.every(r => eq(Object.keys(r).sort(), SLIM)),
  'keys: ' + Object.keys(rows[0]).sort().join(','));
check('getWindow clamps', eq(feed.getWindow([1,2,3], -5, 2), [1,2]) &&
  eq(feed.getWindow([1,2,3], 2, 99), [3]) && eq(feed.getWindow([1,2,3], 9, 2), []));
const t0 = feed.toggleLike(rows.slice(0, 30), rows[3].id);
check('toggleLike patch only two fields', eq(Object.keys(t0.patch).sort(),
  ['list[3].liked', 'list[3].likes']) && t0.list[3].liked === !rows[3].liked &&
  t0.list[3].likes === rows[3].likes + (t0.list[3].liked ? 1 : -1));
check('toggleLike does not mutate input', rows[3].liked !== t0.list[3].liked);
const tMiss = feed.toggleLike(rows.slice(0, 5), 999999);
check('toggleLike unknown id safe', tMiss.index === -1 && eq(tMiss.patch, {}));
// Debouncer with fake scheduler
(function () {
  let timers = [], calls = [];
  const sch = { setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
                clearTimeout: id => { timers[id - 1] = null; } };
  const d = feed.createDebouncer(x => calls.push(x), 150, sch);
  d('a'); d('ab'); d('abc');
  const live = timers.filter(Boolean);
  check('debouncer coalesces to one timer', live.length === 1 && live[0].ms === 150);
  live.forEach(t => t.fn());
  check('debouncer trailing call with last args', eq(calls, ['abc']));
  const d2 = feed.createDebouncer(x => calls.push(x), 150, sch);
  d2('zz'); d2.cancel();
  timers.filter(Boolean).forEach(t => t.fn());
  check('debouncer cancel works', !calls.includes('zz'));
})();
// Speed: 20,000 items
(function () {
  const big = [];
  for (let i = 0; i < 20000; i++) big.push({ id: i % 17000, title: 'Story ' + i,
    category: cats[i % 3], tags: ['river'], likes: i % 500, comments: i % 80,
    updatedAt: NOW - (i % 240) * 3600000, cover: 'c', liked: false,
    description: 'heavy'.repeat(50), rawPayload: { blob: 'z'.repeat(200) } });
  const start = process.hrtime.bigint();
  const out = feed.buildFeed(big, { now: NOW, query: 'story' });
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  check('buildFeed 20000 items fast (<300ms)', ms < 300 && out.length === 17000,
    ms.toFixed(1) + 'ms, rows=' + out.length);
  console.log('INFO buildFeed 20000 items took ' + ms.toFixed(1) + 'ms');
})();
// Page simulation with mocked Page/wx, counting setData calls and bytes
async function pageTests() {
  let pageDef = null;
  global.Page = def => { pageDef = def; };
  global.wx = {};
  delete require.cache[require.resolve(path.join(ws, 'pages/feed/feed.js'))];
  require(path.join(ws, 'pages/feed/feed.js'));
  const page = Object.assign({}, pageDef);
  page.data = JSON.parse(JSON.stringify(pageDef.data));
  let calls = [];
  page.setData = function (patch) {
    calls.push({ patch, bytes: Buffer.byteLength(JSON.stringify(patch)) });
    for (const [k, v] of Object.entries(patch)) {
      const m = k.match(/^list\[(\d+)\](?:\.(\w+))?$/);
      if (m) { if (m[2]) this.data.list[+m[1]][m[2]] = v; else this.data.list[+m[1]] = v; }
      else this.data[k] = v;
    }
  };
  page.onLoad();
  const loadBytes = calls.reduce((s, c) => s + c.bytes, 0);
  check('page onLoad window = 30 rows', page.data.list.length === 30, 'got ' + page.data.list.length);
  check('page onLoad total = 2700', page.data.total === 2700, 'got ' + page.data.total);
  check('page onLoad setData < 20KB', loadBytes < 20000, loadBytes + ' bytes');
  console.log('INFO onLoad setData bytes=' + loadBytes);
  // Reach bottom appends next window cheaply
  calls = []; page.onReachBottom();
  const rbBytes = calls.reduce((s, c) => s + c.bytes, 0);
  const ids = page.data.list.map(r => r.id);
  check('onReachBottom appends to 60 unique rows',
    page.data.list.length === 60 && new Set(ids).size === 60, 'len=' + page.data.list.length);
  check('onReachBottom setData < 20KB', rbBytes < 20000, rbBytes + ' bytes');
  // Like toggle patch
  calls = [];
  page.onToggleLike({ currentTarget: { dataset: { id: page.data.list[0].id } } });
  const likeBytes = calls.reduce((s, c) => s + c.bytes, 0);
  check('like toggle patch < 200 bytes', calls.length === 1 && likeBytes < 200,
    calls.length + ' calls, ' + likeBytes + ' bytes');
  // Debounced search: 5 rapid keystrokes -> 1 update after 150ms
  calls = [];
  for (const q of ['r', 'ri', 'riv', 'rive', 'river'])
    page.onSearchInput({ detail: { value: q } });
  const immediate = calls.length;
  await new Promise(r => setTimeout(r, 260));
  check('search debounced (no immediate setData)', immediate === 0, immediate + ' immediate calls');
  check('search applied once with final query', calls.length === 1 && page.data.query === 'river' &&
    page.data.list.length > 0 && page.data.list.length <= 30,
    calls.length + ' calls, query=' + page.data.query + ', rows=' + page.data.list.length);
  const searchBytes = calls.reduce((s, c) => s + c.bytes, 0);
  check('search setData < 20KB', searchBytes < 20000, searchBytes + ' bytes');
}
pageTests().then(() => {
  console.log('RESULT ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}).catch(e => { console.error(e); process.exit(2); });
