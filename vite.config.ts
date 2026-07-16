import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import { copyFileSync, mkdirSync, existsSync, cpSync } from 'fs';

// Custom plugin to copy static assets for the Chrome extension
function chromeExtensionPlugin() {
  return {
    name: 'chrome-extension',
    closeBundle() {
      const distDir = resolve(__dirname, 'dist');

      // Copy manifest.json
      copyFileSync(
        resolve(__dirname, 'public/manifest.json'),
        resolve(distDir, 'manifest.json')
      );

      // Copy icons
      const iconsDir = resolve(distDir, 'icons');
      if (!existsSync(iconsDir)) mkdirSync(iconsDir, { recursive: true });
      const srcIcons = resolve(__dirname, 'public/icons');
      if (existsSync(srcIcons)) {
        cpSync(srcIcons, iconsDir, { recursive: true });
      }

      // Copy content styles
      const contentDir = resolve(distDir, 'content');
      if (!existsSync(contentDir)) mkdirSync(contentDir, { recursive: true });
      const contentStyleSrc = resolve(__dirname, 'src/content/styles.css');
      if (existsSync(contentStyleSrc)) {
        copyFileSync(contentStyleSrc, resolve(contentDir, 'styles.css'));
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), chromeExtensionPlugin()],
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'chrome91',
    minify: 'esbuild',
    rollupOptions: {
      input: {
        popup: resolve(__dirname, 'popup.html'),
        content: resolve(__dirname, 'src/content/index.ts'),
        background: resolve(__dirname, 'src/background/index.ts'),
      },
      output: {
        entryFileNames: (chunkInfo) => {
          if (chunkInfo.name === 'popup') return 'popup/main.js';
          return `${chunkInfo.name}/index.js`;
        },
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          if (assetInfo.name?.endsWith('.css')) {
            return 'popup/styles.css';
          }
          return 'assets/[name]-[hash][extname]';
        },
      },
    },
  },
});
