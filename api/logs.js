// Team log API for the Grain Trace demo.
// GET  /api/logs  -> the latest 30 synced logs from every device
// POST /api/logs  -> save one log (and its photo) sent by a phone, possibly hours after it was taken offline
// Storage: Vercel Blob. Connect a Blob store to the project and Vercel adds BLOB_READ_WRITE_TOKEN.
import { put, list } from '@vercel/blob';

const clip = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return res.status(503).json({ error: 'storage-not-connected' });
  }
  try {
    if (req.method === 'GET') {
      const { blobs } = await list({ prefix: 'logs/', limit: 1000 });
      blobs.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
      const items = (await Promise.all(blobs.slice(0, 30).map(async (b) => {
        try {
          const r = await fetch(b.url, { cache: 'no-store' });
          return r.ok ? await r.json() : null;
        } catch {
          return null;
        }
      }))).filter(Boolean).sort((a, b) => (b.receivedAt || 0) - (a.receivedAt || 0));
      return res.status(200).json({ items });
    }

    if (req.method === 'POST') {
      const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
      const id = String(b.id || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 40);
      if (!id) return res.status(400).json({ error: 'missing id' });

      let photoUrl = null;
      const prefix = 'data:image/jpeg;base64,';
      if (typeof b.photo === 'string' && b.photo.startsWith(prefix)) {
        const buf = Buffer.from(b.photo.slice(prefix.length), 'base64');
        if (buf.length > 3_000_000) return res.status(413).json({ error: 'photo too large' });
        const p = await put(`photos/${id}.jpg`, buf, {
          access: 'public', contentType: 'image/jpeg', addRandomSuffix: false, allowOverwrite: true,
        });
        photoUrl = p.url;
      }

      const entry = {
        id,
        kind: clip(b.kind, 40),
        title: clip(b.title, 120),
        note: clip(b.note, 1000),
        ref: clip(b.ref, 60),
        device: clip(b.device, 40),
        loggedAt: num(b.loggedAt),
        receivedAt: Date.now(),
        offline: Boolean(b.offline),
        alertId: clip(b.alertId, 20) || null,
        photoUrl,
      };
      // Same id = same file, so a retried upload never creates a duplicate.
      await put(`logs/${id}.json`, JSON.stringify(entry), {
        access: 'public', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true,
      });
      return res.status(200).json(entry);
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: 'server', detail: String((e && e.message) || e).slice(0, 200) });
  }
}
