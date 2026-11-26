import { Analytics } from '@vercel/analytics/react';

/** Vercel Web Analytics (only bundled when the site is built on Vercel). The private dashboard is never counted. */
export default function VercelAnalytics() {
  return <Analytics beforeSend={e => (window.location.hash.startsWith('#admin') || new URL(e.url).hash.startsWith('#admin') || new URL(e.url).pathname.startsWith('/i/') ? null : e)} />;
}
