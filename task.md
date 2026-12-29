# Task: WeChat Mini Program feed performance optimisation (hard)

A community feed mini program renders thousands of items. It is correct but
janky: first paint pushes megabytes through `setData`, every search
keystroke rebuilds and re-sends the whole list, and tapping "like" re-sends
every row. Optimise it **without changing any visible behaviour**.

## Given

- `workspace/` — the mini program as-is. `utils/feed.js` holds the pure
  logic; `pages/feed/feed.js` is the page; `data/catalog.js` is a
  deterministic fictional catalog of 3000 items (300 duplicate ids, heavy
  `description`/`rawPayload` fields, fixed `NOW`).
- No WeChat DevTools needed: logic and page behaviour are exercised in
  plain Node with mocked `Page`/`wx` globals.

## Public API contract (must keep)

`utils/feed.js` exports `buildFeed(items, opts)`, `getWindow(list, start,
size)`, `toggleLike(list, id)`, `createDebouncer(fn, wait, scheduler?)`.

`buildFeed` semantics (unchanged):
- De-duplicate by `id`, keeping the row with the latest `updatedAt`
  (tie: higher `likes`; further tie: first seen).
- Filter by `category` (`'all'` = no filter) and `query` (trimmed,
  case-insensitive substring of title or any tag).
- `score = round2(likes*2 + comments*5 + max(0, 100 - ageHours))`,
  `ageHours = (now - updatedAt)/3600000`, future rows get recency 100.
- Sort `hot` (default): score desc, updatedAt desc, id asc.
  `new`: updatedAt desc, id asc. `likes`: likes desc, updatedAt desc, id asc.
- Must not mutate the input array or its items.

`toggleLike` returns `{list, patch, index}` without mutating the input;
`patch` contains only `list[i].liked` and `list[i].likes` path updates;
unknown id returns `index: -1` and an empty patch.
`createDebouncer` coalesces rapid calls into one trailing call with the
last arguments and supports `.cancel()`.

## Performance requirements (what to fix)

1. `buildFeed` rows are **slim view-models** with exactly the keys
   `id, title, category, score, likes, comments, updatedAt, cover, liked`
   — no `description`, `rawPayload` or `tags` may leak into `setData`.
2. `buildFeed` over 20,000 items completes fast (verifier budget; the
   initial O(n^2) de-duplication and comparator-recomputed scores do not).
3. Page `onLoad` sends only the first **30-row window** (plus `total`);
   total `setData` payload stays under 20 KB.
4. Search input is **debounced 150 ms**: five rapid keystrokes cause one
   rebuild/`setData`, with the final query applied.
5. `onReachBottom` appends the next 30 rows with path updates
   (`list[30]`, `list[31]`, …), payload under 20 KB, no duplicates, and is
   a no-op at the end of the list.
6. Like toggle sends only the two-field patch (< 200 bytes).

## Out of scope

Visual redesign, real network requests, changing score/filter/sort
semantics, adding dependencies.
