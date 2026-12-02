# Grain Trace

Concept demo of paddock-to-plate grain tracking with RFID tracers. It's an installable web app (Android and iPhone) with:

- **Simulated grain chain:** 14-stage flowsheet, RFID readers at stages 2, 6, 8 and 10, a tracer in every 10 t, paddock origin for any ship parcel.
- **Alerts** with recommended next steps and resolutions, shown as **phone notifications**.
- **Field log** with photos that **works with no signal**: logs save on the phone and sync to the shared team log when signal returns.
- **Showcase** screen walking through five use cases.

The grain chain, tags and alerts are simulated sample data. Field logs, photos and notifications are real.

## Structure

```
public/            the app (static files)
  index.html       the whole app
  sw.js            service worker: offline use and notifications
  manifest.webmanifest, icons/
api/logs.js        team log API (GET list, POST one log + photo) on Vercel Blob
api/health.js      quick check: is storage connected?
vercel.json        output folder and headers
```

## Deploy on Vercel (free Hobby plan)

1. On vercel.com: **Add New > Project**, pick this GitHub repo, **Import**. Framework preset: **Other**. Leave build settings as they are and click **Deploy**.
2. Connect storage for the team log: in the project, **Storage > Create > Blob**, name it `grain-trace-logs`, connect it to this project (all environments). Vercel adds `BLOB_READ_WRITE_TOKEN`.
3. **Deployments > ⋯ > Redeploy** so the API picks up the token.
4. Check `https://<your-project>.vercel.app/api/health` shows `"storage": true`.

Without step 2 the app still works; logs just stay on each phone and the Log screen says storage isn't connected.

## Install on a phone

Open the site in Chrome on Android, then **⋮ > Add to home screen > Install** (or the Install prompt). On iPhone, Safari **Share > Add to Home Screen**; notifications on iPhone need the app installed this way (iOS 16.4+).

## Notes

- The team log is public to anyone with the site link, and photos are stored as public Blob URLs with unguessable names. Fine for a demo; add sign-in before real use.
- To clear the team log, delete the `logs/` and `photos/` files in the Blob store on Vercel.
- Every push to `main` redeploys automatically.

## Password lock (private, in-house use)

`middleware.js` locks the whole site (pages, files and `/api`) behind a team password.

1. Vercel → project **grain-trace** → Settings → Environment Variables → add `APP_PASSWORD` (Production) with the team password.
2. Deployments → latest → ⋯ → **Redeploy**.

Users sign in once per device and stay signed in for a year (cookie `gt_auth`). Changing `APP_PASSWORD` and redeploying signs everyone out.
With no `APP_PASSWORD` set, the site is open to anyone with the link. The password is never stored in this (public) repo.
