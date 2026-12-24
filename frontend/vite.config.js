import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Dev only: Vite serves the UI on :5173 and forwards API calls to the backend on :4000.
// changeOrigin stays false so the server's same-origin (CSRF) check works in development.
const api = { target: `http://localhost:${process.env.PORT || 4000}`, changeOrigin: false };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, proxy: { '/api': api, '/uploads': api } },
  build: { outDir: 'dist', emptyOutDir: true },
});
