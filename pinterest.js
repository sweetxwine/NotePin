// Reads public pins from the same feed Pinterest's own website widgets use.
// No account or key is needed. If Pinterest changes it, saving plain links still works.
'use strict';

const TOPICS = [
  { path: 'archdigest/bedrooms', name: 'Bedrooms' },
  { path: 'ikeausa/home-office', name: 'Desk spaces' },
  { path: 'bhg/indoor-plants-we-love', name: 'Plants' },
  { path: 'natgeo/travel', name: 'Travel' },
  { path: 'canva/color-palettes', name: 'Colour palettes' },
  { path: 'food52/baking-and-bread', name: 'Baking' },
  { path: 'nytimes/street-style', name: 'Style' },
  { path: 'marthastewart/crafts', name: 'Making things' },
  { path: 'mindbodygreen/yoga', name: 'Yoga and calm' },
  { path: 'lonelyplanet/europe', name: 'Europe' }
];

const Pinterest = {
  feedUrl: 'https://widgets.pinterest.com/v3/pidgets/',
  _feeds: new Map(),

  isHost(host) { return /^(?:[a-z]{2,3}\.)?pinterest\.(?:com|[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host); },

  // Works out what a pasted link points at: a pin, a short link, a board or a person.
  identify(value) {
    const found = /https?:\/\/\S+/i.exec(String(value || ''));
    const url = safeLink(found ? found[0] : String(value || '').includes('.') && !/\s/.test(String(value).trim()) ? 'https://' + String(value).trim() : '');
    if (!url) return { kind: 'none', url: '' };
    const u = new URL(url);
    if (u.hostname === 'pin.it') return { kind: 'short', url };
    if (!this.isHost(u.hostname)) return { kind: 'web', url };
    const parts = u.pathname.split('/').filter(Boolean);
    if (parts[0] === 'pin') {
      const id = /(\d{5,25})$/.exec(parts[1] || '')?.[1];
      return id ? { kind: 'pin', id, url: 'https://www.pinterest.com/pin/' + id + '/' } : { kind: 'web', url };
    }
    if (!parts.length || ['search', 'ideas', 'today', 'settings', 'business', '_'].includes(parts[0].toLowerCase())) return { kind: 'web', url };
    const tail = parts[1]?.startsWith('_') ? undefined : parts[1];
    return { kind: 'feed', path: tail ? parts[0] + '/' + tail : parts[0], url };
  },

  async fetchJson(url) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(url, { signal: ctl.signal, credentials: 'omit' });
      if (r.status === 404) throw Object.assign(Error('missing'), { missing: true });
      if (!r.ok) throw Error('status ' + r.status);
      return await r.json();
    } finally { clearTimeout(timer); }
  },

  plain(value) {
    const doc = new DOMParser().parseFromString(String(value || ''), 'text/html');
    return doc.body.textContent.replace(/\s+/g, ' ').trim();
  },
  toPin(p) {
    if (!p || !/^\d+$/.test(String(p.id)) || !p.images) return null;
    const small = p.images['236x'], large = p.images['564x'] || small;
    const image = large && cleanImage({ small: small?.url, large: large.url, w: large.width, h: large.height });
    if (!image) return null;
    let title = this.plain(p.rich_metadata?.title) || this.plain(p.description);
    title = title.replace(/(?:\s*#[\p{L}\p{N}_]+)+$/u, '');
    if (title.length > 90) title = title.slice(0, 88).replace(/\s+\S*$/, '') + '…';
    return { id: String(p.id), title, url: 'https://www.pinterest.com/pin/' + p.id + '/', image, tint: /^#[0-9a-f]{6}$/i.test(p.dominant_color) ? p.dominant_color : '' };
  },

  async feed(path) {
    if (this._feeds.has(path)) return this._feeds.get(path);
    const parts = path.split('/').map(p => { try { return encodeURIComponent(decodeURIComponent(p)); } catch { return encodeURIComponent(p); } });
    const url = this.feedUrl + (parts.length === 2 ? 'boards/' + parts.join('/') : 'users/' + parts[0]) + '/pins/';
    const { data } = await this.fetchJson(url);
    const feed = {
      name: this.plain(data?.board?.name || data?.user?.full_name) || path,
      pins: (data?.pins || []).map(p => this.toPin(p)).filter(Boolean)
    };
    this._feeds.set(path, feed);
    return feed;
  },

  // Turns any pasted link into something to save, with a picture when there is one.
  async lookup(value) {
    let link = this.identify(value);
    if (link.kind === 'short') {
      try {
        const r = await this.fetchJson('./api/pin?url=' + encodeURIComponent(link.url));
        link = this.identify(r.url);
      } catch { return { kind: 'short', url: link.url }; }
    }
    if (link.kind !== 'pin') return link;
    try {
      const { data } = await this.fetchJson(this.feedUrl + 'pins/info/?pin_ids=' + link.id);
      return { ...link, pin: this.toPin(data?.[0]) };
    } catch { return link; }
  },

  searchUrl(q) { return 'https://www.pinterest.com/search/pins/?q=' + encodeURIComponent(q); }
};
