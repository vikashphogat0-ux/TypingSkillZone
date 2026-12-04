import { defineConfig } from 'vite';
import react from '@vitejs/react';
import laravel from 'vite-plugin-laravel';

export default defineConfig({
  base: '/',
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  plugins: [
    react(),
    laravel(),
  ],
  server: {
    port: 3000,
    open: true,
  },
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  css: {
    postcss: 'postcss.config.js',
  },
});