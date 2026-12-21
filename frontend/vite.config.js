import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendDirectory = fileURLToPath(new URL('.', import.meta.url));

const stripMobileLayoutMediaPlugin = () => ({
  postcssPlugin: 'strip-mobile-layout-media',
  AtRule: {
    media(atRule) {
      const file = String(atRule.source?.input?.file || '');
      if (/[\\/]duel(?:\.css|[\\/-])/i.test(file)) return;
      const params = String(atRule.params || '');
      if (!params || params.includes('prefers-reduced-motion')) return;
      if (params.includes('orientation: portrait') && params.includes('pointer: coarse')) return;
      const maxWidthMatch = params.match(/max-width:\s*(\d+)px/i);
      const maxHeightMatch = params.match(/max-height:\s*(\d+)px/i);
      const isNarrowWidth = maxWidthMatch && Number(maxWidthMatch[1]) <= 1200;
      const isShortLandscapeHeight = maxHeightMatch && Number(maxHeightMatch[1]) <= 640;
      if (isNarrowWidth || isShortLandscapeHeight) {
        atRule.remove();
      }
    }
  },
  Declaration(decl) {
    if (!decl.value || decl.value.includes('var(--vw') || decl.value.includes('var(--vh')) return;
    if (/(?:d|s|l)?v[wh]\b/i.test(decl.value)) {
      decl.value = decl.value
        .replace(/(-?\d*\.?\d+)(?:d|s|l)?vw\b/gi, 'calc($1 * var(--vw, 1dvw))')
        .replace(/(-?\d*\.?\d+)(?:d|s|l)?vh\b/gi, 'calc($1 * var(--vh, 1dvh))');
    }
  }
});
stripMobileLayoutMediaPlugin.postcss = true;

export default defineConfig({
  base: '/react-build/',
  plugins: [react()],
  css: {
    postcss: {
      plugins: [stripMobileLayoutMediaPlugin()]
    }
  },
  root: frontendDirectory,
  build: {
    outDir: resolve(frontendDirectory, 'react-build'),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        login: resolve(frontendDirectory, 'react.html'),
        start: resolve(frontendDirectory, 'react-start.html'),
        lobby: resolve(frontendDirectory, 'index.html'),
        duel: resolve(frontendDirectory, 'duel.html')
      }
    }
  },
  server: {
    host: '127.0.0.1',
    proxy: {
      '/api': 'http://127.0.0.1:5000',
      '/assets': 'http://127.0.0.1:5000',
      '/login': 'http://127.0.0.1:5000',
      '/start': 'http://127.0.0.1:5000',
      '/start.html': 'http://127.0.0.1:5000',
      '/index.html': 'http://127.0.0.1:5000',
      '/duel.html': 'http://127.0.0.1:5000'
    }
  }
});
