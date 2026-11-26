import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    // True only for builds on Vercel (it sets VERCEL=1); host-specific extras stay out of other builds.
    define: { __ON_VERCEL__: JSON.stringify(!!process.env.VERCEL) },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          // Libraries change rarely: separate files stay cached in the browser when only site code changes.
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
            if (/node_modules\/(motion|motion-dom|motion-utils|framer-motion)\//.test(id)) return 'motion';
            if (id.includes('node_modules/lucide-react/')) return 'icons';
            return undefined;
          },
        },
      },
    },
    server: {
      proxy: { '/api': 'http://localhost:3001' },
      // HMR can be disabled with DISABLE_HMR=true.
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
