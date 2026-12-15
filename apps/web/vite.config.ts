import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // Codespaces serves the dev server on its forwarded URL (*.app.github.dev).
    allowedHosts: ['.app.github.dev'],
    proxy: { '/api': 'http://localhost:3001' },
  },
});
