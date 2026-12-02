import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The site is served as-is by GitHub Pages (Jekyll). The built bundle lives in
// /assets/hub-2026/ and scripts/postbuild.mjs moves the page to /index.html.
// Media (GLB, HDR, screenshots) live in /assets/hub-2026-media/, outside the build.
export default defineConfig({
  base: '/assets/hub-2026/',
  publicDir: 'public',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: '../assets/hub-2026',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 1500,
  },
});
