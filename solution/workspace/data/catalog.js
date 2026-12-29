// Deterministic fictional catalog: 3000 items, some duplicate ids with
// different updatedAt/likes, heavy description field that must never be
// sent through setData.
const NOW = 1767225600000; // fixed "now" for stable reproduction
const CATEGORIES = ['food', 'travel', 'tech', 'sport', 'music'];
const WORDS = ['River', 'Mountain', 'City', 'Ocean', 'Forest', 'Desert', 'Lake', 'Valley'];
function makeItems() {
  const items = [];
  for (let i = 0; i < 3000; i++) {
    const id = i % 2700; // 300 duplicates
    items.push({
      id,
      title: WORDS[i % WORDS.length] + ' Story ' + id,
      category: CATEGORIES[i % CATEGORIES.length],
      tags: [CATEGORIES[i % CATEGORIES.length], WORDS[(i + 3) % WORDS.length].toLowerCase()],
      likes: (i * 37) % 500,
      comments: (i * 17) % 80,
      updatedAt: NOW - ((i * 13) % 240) * 3600000,
      cover: 'https://example.invalid/covers/' + id + '.jpg',
      liked: i % 11 === 0,
      description: ('Long fictional description for item ' + id + '. ').repeat(20),
      rawPayload: { source: 'fictional', blob: 'x'.repeat(400) }
    });
  }
  return items;
}
module.exports = { NOW, CATEGORIES, items: makeItems() };
