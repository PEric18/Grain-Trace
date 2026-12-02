/* Checks the team password and sets the sign-in cookie used by middleware.js. */
import { createHash, timingSafeEqual } from 'node:crypto';

const token = (pw) => createHash('sha256').update('grain-trace-session:' + pw).digest('hex');

async function readForm(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks).toString('utf8');
  return Object.fromEntries(new URLSearchParams(typeof req.body === 'string' ? req.body : raw));
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.statusCode = 405; res.setHeader('Allow', 'POST'); return res.end('Use the sign-in form.'); }
  const pw = process.env.APP_PASSWORD;
  const form = await readForm(req);
  let back = String(form.back || '/');
  if (!back.startsWith('/') || back.startsWith('//')) back = '/';

  if (!pw) { res.statusCode = 303; res.setHeader('Location', back); return res.end(); }

  const a = Buffer.from(token(String(form.password || '')));
  const b = Buffer.from(token(pw));
  if (a.length === b.length && timingSafeEqual(a, b)) {
    res.setHeader('Set-Cookie', `gt_auth=${token(pw)}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax`);
    res.statusCode = 303; res.setHeader('Location', back); res.setHeader('Cache-Control', 'no-store');
    return res.end();
  }
  await new Promise((r) => setTimeout(r, 800)); // slow down guessing
  res.statusCode = 303;
  res.setHeader('Location', back + (back.includes('?') ? '&' : '?') + 'signin=wrong');
  return res.end();
}
