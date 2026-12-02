/*
 * Grain Trace password lock.
 * Every page, file and API call needs the team sign-in cookie once APP_PASSWORD is set in
 * Vercel (Settings > Environment Variables). With no APP_PASSWORD the site stays open.
 */
import { next } from '@vercel/functions';

export const config = {
  // Everything except the sign-in endpoint and the Android app-link file.
  matcher: ['/((?!api/login|\\.well-known/).*)'],
};

async function sessionToken(pw) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('grain-trace-session:' + pw));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default async function middleware(request) {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return next();

  const m = (request.headers.get('cookie') || '').match(/(?:^|;\s*)gt_auth=([a-f0-9]{64})/);
  if (m && m[1] === (await sessionToken(pw))) return next();

  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) {
    return new Response(JSON.stringify({ error: 'Sign in required' }), {
      status: 401, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
    });
  }
  const wrong = url.searchParams.get('signin') === 'wrong';
  url.searchParams.delete('signin');
  return new Response(page(url.pathname + url.search, wrong), {
    status: 401, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function page(back, wrong) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#16201b"><meta name="robots" content="noindex">
<title>Grain Trace · Sign in</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#16201b;color:#16201b;font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:20px}
.c{background:#fbfaf6;border-radius:22px;padding:28px 24px;width:100%;max-width:380px}
h1{font:800 26px/1.1 system-ui;letter-spacing:.02em;margin:0 0 4px}p{margin:0 0 18px;color:#5b6660}
label{display:block;font-weight:600;margin-bottom:6px}
input{width:100%;font:inherit;font-size:18px;padding:14px;border:1.5px solid #cfd4cc;border-radius:14px;background:#fff}
input:focus{outline:3px solid #e2a92a;outline-offset:1px;border-color:#e2a92a}
button{margin-top:14px;width:100%;font:700 17px system-ui;padding:15px;border:0;border-radius:14px;background:#d4961a;color:#16201b}
.e{background:#fde8e6;color:#8f1d12;border-radius:12px;padding:10px 12px;margin-bottom:14px;font-weight:600}
small{display:block;margin-top:16px;color:#7a847e}
</style></head><body><form class="c" method="post" action="/api/login">
<h1>GRAIN TRACE</h1><p>Private app. Enter the team password to continue.</p>
${wrong ? '<div class="e" role="alert">That password is not right. Try again.</div>' : ''}
<label for="pw">Team password</label>
<input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
<input type="hidden" name="back" value="${esc(back)}">
<button type="submit">Sign in</button>
<small>You stay signed in on this device for a year. Ask the app admin if you don't have the password.</small>
</form></body></html>`;
}
