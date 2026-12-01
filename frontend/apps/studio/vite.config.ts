import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import {defineConfig, searchForWorkspaceRoot, type Plugin} from 'vite';
import ViteRails from 'vite-plugin-rails';
import path from 'node:path';
import {tanstackRouter} from '@tanstack/router-plugin/vite';
import {VitePWA} from 'vite-plugin-pwa';

function emitOceansModelAssets(): Plugin {
  return {
    name: 'emit-oceans-model-assets',
    generateBundle() {
      // The lab's model URL is relative to its Studio chunk under assets/.
      for (const filename of ['model.json', 'group1-shard1of1.bin']) {
        this.emitFile({
          type: 'asset',
          fileName: `assets/assets/models/${filename}`,
          source: fs.readFileSync(
            path.resolve(
              __dirname,
              `../../packages/labs/oceans/src/oceans/${filename}`,
            ),
          ),
        });
      }
    },
  };
}

function emitOfflineAppShell(): Plugin {
  return {
    name: 'emit-studio-offline-app-shell',
    generateBundle(_options, bundle) {
      const entry = Object.values(bundle).find(
        output =>
          output.type === 'chunk' &&
          output.isEntry &&
          output.name === 'entrypoints/application.tsx',
      );
      if (!entry || entry.type !== 'chunk') {
        throw new Error('Studio application entry was not emitted.');
      }

      const importedCss = (
        entry as typeof entry & {
          viteMetadata?: {importedCss?: Set<string>};
        }
      ).viteMetadata?.importedCss;
      const stylesheetLinks = [...(importedCss ?? [])]
        .map(
          file => `<link rel="stylesheet" href="/frontend-studio/${file}" />`,
        )
        .join('\n    ');

      this.emitFile({
        type: 'asset',
        fileName: 'offline-app.html',
        source: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="app-config" content='{"observability":{"provider":"none"}}' />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>CodeAI</title>
    ${stylesheetLinks}
  </head>
  <body>
    <div id="vite-root"></div>
    <script type="module" src="/frontend-studio/${entry.fileName}"></script>
  </body>
</html>`,
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({mode}) => {
  const isDev = mode === 'development';

  return {
    build: {
      outDir: 'dist',
    },
    // TFJS (bundled via @code-dot-org/oceans-lab) references bare `global`
    // in its browser entry; shim it to globalThis so the browser context
    // doesn't throw at module-init time.
    define: {
      global: 'globalThis',
    },
    server: {
      allowedHosts: isDev ? ['localhost-studio.code.org'] : undefined,
      fs: {
        // Allow serving files from the workspace root for monorepo setups
        allow: [searchForWorkspaceRoot(process.cwd())],
      },
    },
    resolve: {
      // Force single copies of packages that must be singletons in a monorepo.
      // Without this, Vite resolves @mui/material separately for studio source
      // files and component-library dist files (which externalize their deps),
      // producing two ThemeContext instances and breaking CDO theme overrides.
      dedupe: ['@mui/material', '@emotion/react', '@emotion/styled'],
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    plugins: [
      ViteRails(),
      // https://tanstack.com/router/latest/docs/framework/react/installation/with-vite
      tanstackRouter({
        target: 'react',
        autoCodeSplitting: true,
      }),
      react(),
      emitOceansModelAssets(),
      emitOfflineAppShell(),
      VitePWA({
        strategies: 'injectManifest',
        srcDir: 'src',
        filename: 'sw.ts',
        scope: '/frontend-studio/',
        base: '/frontend-studio/',
        injectRegister: false,
        manifest: false,
        injectManifest: {
          globPatterns: [
            '**/*.{js,css,html,svg,png,jpg,jpeg,webp,gif,mp3,m4a,json,bin}',
          ],
          globIgnores: ['**/ping.txt', '**/index.html'],
          maximumFileSizeToCacheInBytes: 25 * 1024 * 1024,
        },
      }),
    ],
  };
});
