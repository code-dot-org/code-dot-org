// A Vite plugin that serves the design system's icons from the dev server.
//
//   browser ──GET /__dsco/…──▶ vite dev server ──▶ https://dsco.code.org/…
//
// The CDN answers a webfont's CORS request for code.org hosts and localhost
// only, so a dev server opened by its LAN address draws every icon as an
// empty box. Fetched here and served same-origin, nothing is asked of CORS.
// `apply: 'serve'`: a build never has it.

import type {Plugin} from 'vite';

import {CDN, ICON_PROXY_ROUTE} from './iconProxyRoute';

export const iconProxy = (): Plugin => ({
  name: 'world-icon-proxy',
  apply: 'serve',

  configureServer(server) {
    // One fetch per file for the life of the server: the kit's path is versioned.
    const kept = new Map<string, {type: string; body: Buffer}>();

    server.middlewares.use(ICON_PROXY_ROUTE, (request, response) => {
      // Mounted at the route, so `url` is what follows it.
      const path = (request.url ?? '').replace(/^\/+/, '').split('?')[0];
      void (async () => {
        try {
          let file = kept.get(path);
          if (!file) {
            const answer = await fetch(CDN + path);
            if (!answer.ok) {
              response.statusCode = answer.status;
              response.end();
              return;
            }
            const type =
              answer.headers.get('content-type') ?? 'application/octet-stream';
            let body = Buffer.from(await answer.arrayBuffer());
            // The sheets name their webfonts by the CDN's full address.
            if (type.includes('css')) {
              body = Buffer.from(
                body.toString('utf8').split(CDN).join(ICON_PROXY_ROUTE),
              );
            }
            file = {type, body};
            kept.set(path, file);
          }
          response.setHeader('content-type', file.type);
          response.setHeader('cache-control', 'max-age=86400');
          response.end(file.body);
        } catch (error) {
          server.config.logger.error(
            `Icon proxy: ${error instanceof Error ? error.message : String(error)}`,
          );
          response.statusCode = 502;
          response.end();
        }
      })();
    });
  },
});

export default iconProxy;
