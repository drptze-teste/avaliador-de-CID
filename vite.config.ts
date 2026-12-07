import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'path';

// Nenhuma chave de API é injetada no bundle: a IA roda apenas no servidor.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  server: { port: 3000, host: '0.0.0.0', hmr: process.env.DISABLE_HMR !== 'true' },
  build: {
    rollupOptions: { output: { manualChunks: { charts: ['recharts'] } } },
  },
});
