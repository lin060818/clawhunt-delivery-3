// Initial page: pushes the whole heavy list through setData on load,
// re-runs and re-sends everything on every keystroke, and re-sends the
// full list for a single like toggle.
const { buildFeed, toggleLike } = require('../../utils/feed');
const catalog = require('../../data/catalog');
Page({
  data: { list: [], total: 0, query: '' },
  onLoad() {
    const all = buildFeed(catalog.items, { now: catalog.NOW });
    this._all = all;
    this.setData({ list: all, total: all.length });
  },
  onSearchInput(e) {
    const query = e.detail.value;
    const all = buildFeed(catalog.items, { now: catalog.NOW, query });
    this._all = all;
    this.setData({ query, list: all, total: all.length });
  },
  onReachBottom() {},
  onToggleLike(e) {
    const r = toggleLike(this.data.list, e.currentTarget.dataset.id);
    this.setData({ list: r.list });
  }
});
