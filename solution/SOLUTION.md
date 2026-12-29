# Reference solution notes

1. **De-duplication** — `findIndex` inside the loop made `buildFeed`
   O(n^2). A `Map` keyed by `id` keeps the same winner rule in O(n).
2. **Score/search computed once** — the comparator recomputed `scoreOf`
   O(n log n) times and search text was rebuilt per call. Rows are now
   decorated with their score once, sorted, then undecorated.
3. **Slim view-models** — rows previously spread the whole item, so
   `description` (~1 KB) and `rawPayload` crossed `setData` for every row.
   Only the nine rendered fields are returned.
4. **Windowing** — the page keeps the full slim list in memory (`_all`,
   never in `data`) and sends 30 rows at a time; `onReachBottom` appends
   with `list[i]` path updates instead of re-sending the array.
5. **Debounced search** — keystrokes coalesce for 150 ms; only the final
   query rebuilds and re-renders the first window.
6. **Patch toggle** — liking sends `list[i].liked` + `list[i].likes`
   only, instead of the whole list.

Measured with `verifier/verify.js` (see `verification/run-log.txt`):
initial workspace fails the slim-row, payload, debounce and speed checks;
the reference and an independently written alternative pass all checks.
