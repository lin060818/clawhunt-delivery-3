// Reference page: only a 30-row window of slim view-models ever crosses
// setData; search input is debounced; scrolling appends the next window
// with path updates; a like toggle patches two fields of one row.
const { buildFeed, getWindow, toggleLike, createDebouncer } = require('../../utils/feed');
const catalog = require('../../data/catalog');
const PAGE_SIZE = 30;
Page({
  data: { list: [], total: 0, query: '' },
  onLoad() {
    this._all = buildFeed(catalog.items, { now: catalog.NOW });
    this._shown = Math.min(PAGE_SIZE, this._all.length);
    this.setData({ list: getWindow(this._all, 0, PAGE_SIZE), total: this._all.length });
    this._search = createDebouncer(query => {
      this._all = buildFeed(catalog.items, { now: catalog.NOW, query });
      this._shown = Math.min(PAGE_SIZE, this._all.length);
      this.setData({ query, list: getWindow(this._all, 0, PAGE_SIZE), total: this._all.length });
    }, 150);
  },
  onSearchInput(e) { this._search(e.detail.value); },
  onReachBottom() {
    if (this._shown >= this._all.length) return;
    const next = getWindow(this._all, this._shown, PAGE_SIZE);
    const patch = {};
    next.forEach((row, i) => { patch['list[' + (this._shown + i) + ']'] = row; });
    this._shown += next.length;
    this.setData(patch);
  },
  onToggleLike(e) {
    const r = toggleLike(this.data.list, e.currentTarget.dataset.id);
    if (r.index !== -1) this.setData(r.patch);
  }
});
