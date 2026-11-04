import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import App from './App.tsx';
import './index.css';
import { registerWebMcp } from './agent/webmcp';

// Read-only tools for in-browser AI agents (no effect without navigator.modelContext)
registerWebMcp();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {/* Visitor counts (Vercel → Analytics). The private dashboard is never counted. */}
    <Analytics beforeSend={e => (window.location.hash.startsWith('#admin') || new URL(e.url).hash.startsWith('#admin') ? null : e)} />
  </StrictMode>,
);
