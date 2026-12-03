import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

// Standalone app: deliberately outside the pnpm workspace globs (see README).
export default defineConfig({
  plugins: [react()],
  server: {host: '127.0.0.1', port: 5180, strictPort: true},
  preview: {host: '127.0.0.1', port: 5181, strictPort: true},
});
