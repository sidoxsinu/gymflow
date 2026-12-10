import { defineConfig } from 'vite';

export default defineConfig({
  build: { outDir: 'dist/client', target: 'safari16' },
  server: {
    host: '127.0.0.1',
    port: Number(process.env.VITE_PORT ?? 5173),
    strictPort: true,
    proxy: { '/api': { target: `http://127.0.0.1:${process.env.PORT ?? 8787}` } },
  },
});
