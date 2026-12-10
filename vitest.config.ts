import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { environment: 'node', include: ['{shared,server,src}/**/*.test.{ts,tsx}'] },
});
