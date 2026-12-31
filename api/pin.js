// Follows a short pin.it link to the full pin address.
// Browsers are not allowed to do this themselves, and it is the kind of link
// the Pinterest iPhone app copies. Runs on Vercel, and in serve.cjs locally.
// It only ever contacts Pinterest, and only returns an address.
'use strict';

const allowed = u => u.protocol === 'https:' && !u.port && !u.username &&
  (u.hostname === 'pin.it' || /^(?:[a-z]{2,3}\.)?pinterest\.(?:com|[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(u.hostname));

async function resolvePin(value, fetcher = fetch) {
  let url;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol === 'http:') url.protocol = 'https:';
  if (url.hostname !== 'pin.it' || !allowed(url)) return null;
  for (let hop = 0; hop < 6; hop++) {
    const id = url.hostname !== 'pin.it' && /^\/pin\/(?:[^/]*--)?(\d{5,25})(?:\/|$)/.exec(url.pathname)?.[1];
    if (id) return 'https://www.pinterest.com/pin/' + id + '/';
    const res = await fetcher(url.href, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { 'user-agent': 'Mozilla/5.0 NotePin' } });
    const next = res.headers.get('location');
    if (!next) return null;
    url = new URL(next, url);
    if (!allowed(url)) return null;
  }
  return null;
}

module.exports = async (req, res) => {
  const target = new URL(req.url, 'http://localhost').searchParams.get('url') || '';
  let found = null, failed = false;
  try { found = await resolvePin(target); } catch { failed = true; }
  res.statusCode = found ? 200 : failed ? 502 : 404;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', found ? 'public, max-age=86400' : 'no-store');
  res.end(JSON.stringify(found ? { url: found } : { error: 'Could not find that pin.' }));
};
module.exports.resolvePin = resolvePin;
