import { resolve } from 'node:path';
import type { IncomingMessage } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';

function readNodeRequestBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolveBody, rejectBody) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolveBody(Buffer.concat(chunks).toString('utf-8')));
    req.on('error', rejectBody);
  });
}

/**
 * 本機開發用輕量 API Middleware：讓 Vite dev server 直接掛載 /api/search，
 * 與線上 Serverless Function 共用同一份 api/search.ts handler。
 */
function localApiMiddlewarePlugin(): Plugin {
  const apiEntryPath = resolve(__dirname, '../api/search.ts');

  return {
    name: 'homescope-local-api-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const urlPath = (req.url ?? '').split('?')[0];
        if (urlPath !== '/api/search') {
          next();
          return;
        }

        try {
          const mod = (await server.ssrLoadModule(apiEntryPath)) as {
            GET?: (request: Request) => Promise<Response>;
            POST?: (request: Request) => Promise<Response>;
          };

          const method = (req.method ?? 'GET').toUpperCase();
          const origin = `http://${req.headers.host ?? '127.0.0.1:5173'}`;
          const fullUrl = new URL(req.url ?? '/api/search', origin).toString();
          const headers = new Headers();
          for (const [key, value] of Object.entries(req.headers)) {
            if (typeof value === 'string') {
              headers.set(key, value);
            } else if (Array.isArray(value)) {
              headers.set(key, value.join(', '));
            }
          }

          let response: Response;
          if (method === 'GET' && mod.GET) {
            response = await mod.GET(new Request(fullUrl, { method: 'GET', headers }));
          } else if (method === 'POST' && mod.POST) {
            const rawBody = await readNodeRequestBody(req);
            response = await mod.POST(
              new Request(fullUrl, {
                method: 'POST',
                headers,
                body: rawBody,
              }),
            );
          } else {
            response = new Response(
              JSON.stringify({ error: 'Method Not Allowed' }),
              { status: 405, headers: { 'Content-Type': 'application/json' } },
            );
          }

          res.statusCode = response.status;
          response.headers.forEach((value, key) => {
            res.setHeader(key, value);
          });
          const text = await response.text();
          res.end(text);
        } catch (error) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              mode: 'error',
              errorCode: 'UPSTREAM_ERROR',
              notice:
                error instanceof Error
                  ? `本機 API 執行失敗：${error.message}`
                  : '本機 API 執行失敗。',
            }),
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [vue(), localApiMiddlewarePlugin()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
      '@homescope/shared': resolve(__dirname, '../shared/src/index.ts'),
      '@homescope/server': resolve(__dirname, '../server/src/index.ts'),
    },
  },
  css: {
    preprocessorOptions: {
      scss: {
        quietDeps: true,
        silenceDeprecations: [
          'import',
          'global-builtin',
          'color-functions',
          'if-function',
        ],
      },
    },
  },
});
