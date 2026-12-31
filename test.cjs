// Run with: node test.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { resolvePin } = require('./api/pin.js');
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

(async () => {
  const saved = new Map();
  const localStorage = new Proxy({
    getItem: k => saved.has(k) ? saved.get(k) : null, setItem: (k, v) => { saved.set(k, v); }, removeItem: k => { saved.delete(k); }
  }, { ownKeys: () => [...saved.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }) });
  const context = vm.createContext({ URL, Date, Math, console, localStorage, setTimeout, clearTimeout, structuredClone, atob, Blob });
  vm.runInContext(read('store.js') + '\n' + read('pinterest.js') + '\n;globalThis.t={Store,Pinterest,cleanData,safeLink,shiftDay}', context);
  const { Store, Pinterest, cleanData, safeLink, shiftDay } = context.t;
  const same = (a, b) => assert.deepEqual(JSON.parse(JSON.stringify(a)), b);

  // Links
  assert.equal(safeLink('javascript:alert(1)'), '');
  assert.equal(Pinterest.identify('https://www.pinterest.com/pin/some-title--99360735500167749/?x=1').id, '99360735500167749');
  assert.equal(Pinterest.identify('Look at this! https://pin.it/4xYz').kind, 'short');
  assert.equal(Pinterest.identify('https://za.pinterest.com/pin/99360735500167749/sent/').kind, 'pin');
  same(Pinterest.identify('pinterest.com/amara/dream-room'), { kind: 'feed', path: 'amara/dream-room', url: 'https://pinterest.com/amara/dream-room' });
  assert.equal(Pinterest.identify('https://pinterest.evil.com/pin/99360735500167749/').kind, 'web');
  assert.equal(Pinterest.identify('not a link').kind, 'none');

  // Cleaning never lets unsafe or broken values through
  const d = cleanData({ boards: [{ id: 'b', name: '', color: 'x', pins: [{ url: 'javascript:1', image: { large: 'https://evil.com/a.jpg' }, tint: 'red;x' }] }], goals: [null], entries: [{ body: 5, date: 'soon' }], moods: { '2026-01-01': 'Happy', bad: 'Happy' }, follows: [{ path: '../../x' }] });
  assert.equal(d.boards[0].pins[0].url, ''); assert.equal(d.boards[0].pins[0].image, null); assert.equal(d.boards[0].pins[0].tint, '');
  assert.equal(d.goals.length, 0); same(d.moods, { '2026-01-01': 'Happy' }); assert.equal(d.follows.length, 0);
  assert.equal(shiftDay('2026-03-01', -1), '2026-02-28');

  // Unreadable data is set aside, never replaced
  saved.set('notepin-v2', '{broken');
  await Store.load();
  assert.equal([...saved].find(([k]) => k.startsWith('notepin-rescued-'))[1], '{broken');

  // The short-link helper only follows Pinterest addresses
  const hops = map => async url => ({ headers: new Headers(map[url] ? { location: map[url] } : {}) });
  assert.equal(await resolvePin('https://pin.it/a', hops({ 'https://pin.it/a': 'https://api.pinterest.com/url_shortener/a/redirect/', 'https://api.pinterest.com/url_shortener/a/redirect/': 'https://www.pinterest.com/pin/99360735500167749/sent/?x=1' })), 'https://www.pinterest.com/pin/99360735500167749/');
  assert.equal(await resolvePin('https://pin.it/a', hops({ 'https://pin.it/a': 'http://169.254.169.254/' })), null);
  assert.equal(await resolvePin('https://example.com/pin/99360735500167749/', () => { throw Error('should not fetch'); }), null);

  // Every file the app and its offline copy need exists, and the preview server offers it
  const needed = [...read('sw.js').match(/FILES = \[(.*?)\]/s)[1].matchAll(/'\.\/([^']+)'/g)].map(m => m[1]);
  const linked = [...read('index.html').matchAll(/(?:src|href)="\.\/([^"]+)"/g)].map(m => m[1]);
  for (const f of new Set([...needed, ...linked])) {
    assert.ok(fs.existsSync(path.join(__dirname, f)), f + ' is missing');
    assert.ok(read('serve.cjs').includes("'" + f + "'"), f + ' is not served');
    assert.ok(needed.includes(f), f + ' is not saved for offline use');
  }
  console.log('All NotePin tests passed.');
})().catch(err => { console.error(err); process.exit(1); });
