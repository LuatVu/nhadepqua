import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Files share one database: sign-ins purge expired refresh tokens, which would delete the
    // token-store contract test's fixed-clock rows mid-race. Run files one at a time.
    fileParallelism: false,
    // Starting the whole app (catalog of ~3,300 wards, URL lookup) can take over 10 s on a cold machine.
    hookTimeout: 30_000,
  },
});
