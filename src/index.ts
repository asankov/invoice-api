import { fromHono } from 'chanfana';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { routes } from './routes';
import { mountMcp } from './mcp';

// Start a Hono app
const app = new Hono<{ Bindings: Env }>();

// Trust the runtime's Access context, never a caller-supplied header or cookie.
// Register before every route, including Swagger, OpenAPI, and fallback pages.
app.use('*', async (c, next) => {
  if (!(c.executionCtx as ExecutionContext).access) {
    return c.json({ error: 'Cloudflare Access login required' }, 403, {
      'Cache-Control': 'no-store',
    });
  }
  await next();
});

app.onError((error, c) => {
  if (error instanceof HTTPException) {
    return c.json({ error: error.message }, error.status);
  }
  console.error(error);
  return c.json({ error: 'Internal server error' }, 500);
});

// Setup OpenAPI registry
const openapi = fromHono(app, {
  docs_url: '/docs',
});

for (const { method, path, endpoint } of routes) {
  openapi[method](path, endpoint);
}
mountMcp(app);

// Export the Hono app
export default app;
