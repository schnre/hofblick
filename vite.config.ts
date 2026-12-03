import { defineConfig } from 'vitest/config';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { viteStaticCopy } from 'vite-plugin-static-copy';
import type { Plugin } from 'vite';

// Trägt nach dem Build die App-Dateien (JS/CSS, ohne den grossen Cesium-Teil) in den Service Worker ein,
// damit die App schon nach dem ersten Besuch offline startet. Cesium wird bei der ersten Nutzung gecacht.
function swVorabListe(): Plugin {
  return {
    name: 'hofblick-sw-vorab',
    apply: 'build',
    closeBundle() {
      const dateien = readdirSync('dist/assets')
        .filter((f) => /\.(js|css)$/.test(f) && !/cesium/i.test(f))
        .map((f) => `./assets/${f}`);
      const sw = readFileSync('dist/sw.js', 'utf8').replace('const VORAB = [];', `const VORAB = ${JSON.stringify(dateien)};`);
      writeFileSync('dist/sw.js', sw);
    },
  };
}

// Relative Basis, damit die App unter https://<user>.github.io/<repo>/ ohne Anpassung läuft.
// CesiumJS braucht seine Worker, Assets und Widgets als statische Dateien unter ./cesium/.
const cesiumQuelle = 'node_modules/cesium/Build/Cesium';

export default defineConfig({
  base: './',
  define: { CESIUM_BASE_URL: JSON.stringify('./cesium') },
  plugins: [
    swVorabListe(),
    viteStaticCopy({
      targets: [
        { src: `${cesiumQuelle}/Workers`, dest: 'cesium' },
        { src: `${cesiumQuelle}/ThirdParty`, dest: 'cesium' },
        { src: `${cesiumQuelle}/Assets`, dest: 'cesium' },
        { src: `${cesiumQuelle}/Widgets`, dest: 'cesium' },
      ],
    }),
  ],
  build: { outDir: 'dist', target: 'es2022', sourcemap: false, chunkSizeWarningLimit: 6000 },
  test: { environment: 'node', include: ['tests/**/*.test.ts', 'src/**/*.test.ts'], setupFiles: ['tests/setup.ts'] },
});
