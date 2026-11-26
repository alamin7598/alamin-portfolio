# Al Amin — Portfolio

React + Vite + Tailwind portfolio (English / বাংলা, dark / light).

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build -> dist/
```

## Deploy on Vercel
Import the repo in Vercel — `vercel.json` already sets the Vite build (`npm run build`, output `dist`).

## Deploy on Hostinger (Node.js app)
`npm install` (builds via postinstall) then `npm start` (`server.js` → `server/index.mjs`): serves the site, the `vercel.json` rewrites and the `/api` handlers, with data stored as files in `LOCAL_STORE_DIR`. Step-by-step guide (Bangla): [HOSTINGER.md](HOSTINGER.md). Test copies on Google Cloud Run (Docker): [CLOUD-RUN.md](CLOUD-RUN.md).

## Backups
Dashboard → **Backup → Download full backup** saves every stored item (content, blog, bookings, students, leads, reviews, photos, login) to one file; **Restore full backup** loads it back, on the same host or a new one.

## Admin panel
Open `/#admin` (or the small "Admin" link in the footer). The first visit asks for a one-time setup key (`ADMIN_SETUP_KEY`) and a passcode.
Content (projects, contact/social links, media, appointments) is saved through the `/api` routes to Vercel Blob (`BLOB_READ_WRITE_TOKEN`), so edits are live for every visitor.

```bash
node scripts/dev-api.mjs   # local API on :3001 with a file-based store (.local-store/)
npm run dev                # site on :3000, proxies /api to the local API
```

Defaults live in `src/data/siteData.ts`. Drop `public/Al_Amin_Resume.pdf` to make "Download Resume" download a PDF (otherwise it opens the print dialog).
