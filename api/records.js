// Live records API for Grain Trace Live (no simulation).
// GET  /api/records -> every tracer dose and detection-point read, newest first (up to 1000)
// POST /api/records -> save one record made on a phone (maybe hours later, after being offline).
// The record id is made on the phone, so a retried upload overwrites the same file and never duplicates.
// Storage: the project's Vercel Blob store (BLOB_READ_WRITE_TOKEN). The site's password lock covers this route.
import { put, list } from '@vercel/blob';

const clip = (v, n) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
const ID = /^[A-Za-z0-9-]{6,48}$/;
const TRACER = /^[A-Z0-9-]{2,24}$/;
let memo = { at: 0, items: null };

async function readAll() {
  if (memo.items && Date.now() - memo.at < 4000) return memo.items;
  const blobs = [];
  let cursor;
  do {
    const r = await list({ prefix: 'records/', limit: 1000, cursor });
    blobs.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor && blobs.length < 1000);
  const items = (await Promise.all(blobs.map(async (b) => {
    try { const r = await fetch(b.url, { cache: 'no-store' }); return r.ok ? await r.json() : null; } catch { return null; }
  }))).filter(Boolean).sort((a, b) => (b.at || 0) - (a.at || 0));
  memo = { at: Date.now(), items };
  return items;
}

function clean(b) {
  const type = b.type === 'read' ? 'read' : b.type === 'dose' ? 'dose' : null;
  if (!type || !ID.test(String(b.id || ''))) return null;
  const tracers = (Array.isArray(b.tracers) ? b.tracers : []).map((t) => String(t).toUpperCase()).filter((t) => TRACER.test(t)).slice(0, 40);
  if (!tracers.length) return null;
  const gps = Array.isArray(b.gps) && b.gps.length === 2 && b.gps.every((v) => Number.isFinite(Number(v))) ? b.gps.map(Number) : null;
  const r = {
    id: b.id, type, tracers, gps,
    at: num(b.at) || Date.now(), receivedAt: Date.now(),
    by: clip(b.by, 60), device: clip(b.device, 40), offline: Boolean(b.offline), note: clip(b.note, 500),
  };
  if (type === 'dose') Object.assign(r, { cb: clip(b.cb, 12), farm: clip(b.farm, 4), pad: clip(b.pad, 60), load: clip(b.load, 24), tonnes: num(b.tonnes) || 20 });
  else Object.assign(r, { stage: Math.max(1, Math.min(14, Math.round(num(b.stage) || 1))), point: clip(b.point, 60) });
  return r;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).json({ error: 'storage-not-connected' });
  try {
    if (req.method === 'GET') return res.status(200).json({ items: await readAll(), at: Date.now() });
    if (req.method === 'POST') {
      const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const r = clean(b);
      if (!r) return res.status(400).json({ error: 'bad record' });
      await put(`records/${r.id}.json`, JSON.stringify(r), {
        access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true,
      });
      memo = { at: 0, items: null };
      return res.status(200).json(r);
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: 'server', detail: String((e && e.message) || e).slice(0, 200) });
  }
}
