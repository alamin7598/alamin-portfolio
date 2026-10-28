# Al Amin — Portfolio

React + Vite + Tailwind portfolio (English / বাংলা, dark / light).

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # production build -> dist/
```

## Deploy on Vercel
Import the repo in Vercel — `vercel.json` already sets the Vite build (`npm run build`, output `dist`).

## Featured projects & Admin panel
- Project data lives in `src/data/siteData.ts` (title, category, bilingual description, highlights, tech, live link, optional cover image).
- Open `/#admin` (or the small "Admin" link in the footer) to add / edit / hide / reorder projects and edit contact & social links. The first visit asks you to set a passcode.
- Admin edits are stored **in your browser only**. To publish them for everyone: *Backup -> Export JSON*, copy the values into `src/data/siteData.ts`, commit and redeploy.
- A project without a cover image gets an auto-generated 3D browser mockup; upload a screenshot (or use the "Live screenshot" button) in the editor to replace it.
- Drop `public/Al_Amin_Resume.pdf` to make "Download Resume" download a PDF (otherwise it opens the print dialog).
