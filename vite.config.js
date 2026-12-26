import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ plugins: [react()], base: './', worker: { format: 'es', rollupOptions: { output: { entryFileNames: 'assets/[name].js' } } }, // fixed names: the website's front page starts the same handwriting worker
  build: { chunkSizeWarningLimit: 4000 } });
