// Netlify version of api/pin.js: follows a short pin.it link, at /api/pin.
import pin from '../../api/pin.js';

export default async req => {
  const headers = {};
  let status = 200, body = '';
  await pin({ url: req.url }, {
    set statusCode(v) { status = v; },
    setHeader: (k, v) => { headers[k] = v; },
    end: v => { body = v; }
  });
  return new Response(body, { status, headers });
};

export const config = { path: '/api/pin' };
