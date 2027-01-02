import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json';

// BETA=1 builds the beta site (solo.kdc.sh/dune-war-for-arrakis-beta, see beta.yml). It shares a
// domain with the live app, and so its localStorage: every 'dwfa.*' key becomes 'dwfa-beta.*', so
// neither site can read or overwrite the other's games and settings.
const BETA = process.env.BETA === '1';
const version = BETA ? `${pkg.version}-beta${process.env.GITHUB_SHA ? `.${process.env.GITHUB_SHA.slice(0, 7)}` : ''}` : pkg.version;
const betaStorage = {
  name: 'beta-storage-keys',
  enforce: 'pre' as const,
  transform: (code: string, id: string) =>
    /\/src\/.*\.tsx?$/.test(id) && code.includes("'dwfa.") ? { code: code.replaceAll("'dwfa.", "'dwfa-beta."), map: null } : null,
};
const betaTitle = {
  name: 'beta-title',
  transformIndexHtml: (html: string) => html.replace('<title>', '<title>BETA · ').replace('</title>', '</title>\n    <meta name="robots" content="noindex" />'),
};

// Counts visits to the live app with Cloudflare Web Analytics (no cookies). Only deploy.yml sets the
// token, so the beta, local builds and browser tests are never counted. The token is public: it is in the page.
const beaconToken = BETA ? undefined : process.env.CF_BEACON_TOKEN;
const beacon = {
  name: 'cloudflare-web-analytics',
  transformIndexHtml: () => [
    {
      tag: 'script',
      attrs: { type: 'module', src: 'https://static.cloudflareinsights.com/beacon.min.js', 'data-cf-beacon': JSON.stringify({ token: beaconToken }) },
      injectTo: 'body' as const,
    },
  ],
};

// Vite app config. The pure-TS engine lives in src/engine and is consumed by the UI in src/ui.
export default defineConfig({
  root: '.',
  // Relative asset paths so the production build also works when dist/index.html is opened
  // directly (file://), not just when served. Dev still requires `npm run dev`.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(version) },
  // Vitest covers the unit suites only; e2e/*.spec.ts belongs to Playwright.
  test: { include: ['src/**/*.test.ts'] },
  plugins: [
    ...(BETA ? [betaStorage, betaTitle] : []),
    ...(beaconToken ? [beacon] : []),
    react(),
    // PWA: installable + offline at the table (replaces the scrapped Capacitor plan). The service
    // worker precaches the built assets and auto-updates on new deploys.
    VitePWA({
      registerType: 'autoUpdate',
      // The /v2/ preview is its own app (own SW, scoped there) — the root SW must not serve
      // the v1 shell for its navigations.
      workbox: { navigateFallbackDenylist: [/^\/v2\//] },
      includeAssets: ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon.svg', 'favicon.ico', 'favicon-32.png'],
      manifest: {
        name: `Unofficial Solo Companion for Dune: War for Arrakis${BETA ? ' (beta)' : ''}`,
        short_name: BETA ? 'DWFA Beta' : 'DWFA Solo',
        description:
          'Runs the Mahdi solo-mode Harkonnen AI for Dune: War for Arrakis. You play Atreides on the physical board; the app decides the Harkonnen actions.',
        theme_color: '#8b1f30',
        background_color: '#e8d9b8',
        display: 'standalone',
        start_url: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
});
