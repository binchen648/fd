import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { isBuiltin } from 'node:module'
import path from 'path'

export default defineConfig({
  plugins: [
    react(),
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
