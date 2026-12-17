import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  // No GitHub Pages o app fica em /<nome-do-repositório>/ (definido pelo workflow).
  base: process.env.BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  worker: { format: 'es' },
  test: { environment: 'node' },
} as never);
