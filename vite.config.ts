import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

export default defineConfig({
  build: {
    // Unminified ESM + .d.ts come from `tsc`; Vite adds a minified CDN bundle.
    emptyOutDir: false,
    sourcemap: true,
    lib: {
      entry: 'src/index.ts',
      formats: ['es'],
      fileName: () => 'stripe-form.min.js',
    },
    // Vite leaves whitespace in ES-format libraries; this bundle is for <script> tags, so minify fully.
    rolldownOptions: { output: { minify: true } },
  },
  test: {
    globals: true,
    // Real Chromium: form-associated custom elements and <dialog> aren't implemented in DOM simulators.
    browser: {
      enabled: true,
      headless: true,
      provider: playwright(),
      instances: [{ browser: 'chromium' }],
    },
  },
});
