import { defineConfig } from 'vite';

export default defineConfig({
  // Keep prior hashed chunks while an owner tab is running during a local rebuild.
  build: { outDir: 'dist/client', target: 'safari16', emptyOutDir: false },
  server: {
    host: '127.0.0.1',
    port: Number(process.env.VITE_PORT ?? 5173),
    strictPort: true,
    proxy: { '/api': { target: `http://127.0.0.1:${process.env.PORT ?? 8787}` } },
  },
});
