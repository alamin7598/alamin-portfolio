import {StrictMode, Suspense, lazy} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { registerWebMcp } from './agent/webmcp';
import { initialLang, loadAr } from './i18n';
import { capturePromo } from './promoLink';

// Read-only tools for in-browser AI agents (no effect without navigator.modelContext)
registerWebMcp();
// A landing page or ad link with ?promo=CODE: kept for the visit, so the booking form fills it in
capturePromo();

// Vercel Web Analytics exists only on Vercel, so it is only built in there. On Hostinger (and any other host)
// visitor statistics come from Google Analytics, switched on in the dashboard.
const VercelAnalytics = __ON_VERCEL__ ? lazy(() => import('./components/VercelAnalytics')) : null;

const start = () => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {VercelAnalytics && <Suspense fallback={null}><VercelAnalytics /></Suspense>}
  </StrictMode>,
);
// An Arabic visit waits for the Arabic dictionary, so the page never flashes English first.
if (initialLang() === 'ar') loadAr().then(start, start); else start();
