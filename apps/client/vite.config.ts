import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { isBuiltin } from 'node:module'
import path from 'path'

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'Fate/Domination',
        short_name: 'Fate/Domination',
        lang: 'zh-CN',
        description: 'Fate/Domination 圣杯战争卡牌对战（支持离线单机与云端联机）',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'landscape',
        background_color: '#070a14',
        theme_color: '#070a14',
        icons: [
          {
            src: 'icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,ico}'],
        globIgnores: ['assets/fd/**'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
        navigateFallbackDenylist: [
          /^\/api(\/|$)/,
          /^\/rooms(\/|$)/,
          /^\/event-pools(\/|$)/,
          /^\/health(\/|$)/,
          /^\/internal(\/|$)/,
        ],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              /^\/(?:api|rooms|event-pools|health|internal)(?:\/|$)/.test(url.pathname),
            handler: 'NetworkOnly',
          },
          {
            urlPattern: ({ url }) => url.pathname.includes('/assets/fd/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'fd-art-audio-v1',
              expiration: {
                maxEntries: 1500,
                maxAgeSeconds: 30 * 24 * 60 * 60,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
        ],
      },
    }),
    {
      name: 'reject-node-imports-in-browser-bundle',
      apply: 'build',
      generateBundle(_, bundle) {
        for (const output of Object.values(bundle)) {
          if (output.type !== 'chunk') continue
          // A valid release is V3-only, including lazy chunks. Do not silently
          // ship the legacy table or fixture entry points behind a query flag.
          const retired = Object.keys(output.modules).find(id =>
            /\/src\/(?:DeveloperApp|pages\/MatchTable|prototype\/(?:BattlefieldPrototypeStudio|fx\/FxPlayground|v3\/(?:V3ArcaneTablePrototype|sandbox\/V3RosterSandbox|f05b\/F05BFixtureShowcase|f05d\/F05DFixtureShowcase|f06a\/F06AFixtureShowcase)))\.tsx$/.test(id.replaceAll('\\', '/')))
          if (retired) this.error(`Developer-only page in production bundle: ${retired}`)
          const builtin = [...output.imports, ...output.dynamicImports].find(isBuiltin)
          if (builtin) this.error(`${output.fileName} imports Node builtin ${builtin}, which cannot run in a browser`)
        }
      },
    },
  ],
  server: {
    port: 3000
  },
  worker: {
    format: 'es',
  },
  build: {
    outDir: 'dist',
    sourcemap: process.env.NODE_ENV !== 'production',
    rollupOptions: {
      external: ['node:fs', 'node:path', 'node:fs/promises'],
      output: {
        // Let Rollup follow the client's browser-safe entry points. Forcing the
        // workspace package roots here pulls in their Node-only tooling.
        manualChunks: {
          vendor: ['react', 'react-dom']
        }
      }
    }
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src')
    }
  },
  base: process.env.VITE_BASE_PATH || './'
})
