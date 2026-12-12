import { McpServer } from '@modelcontextprotocol/server';
import { createMcpHandler } from 'agents/mcp/server';
import type { Hono } from 'hono';
import { z } from 'zod';
import type { AppContext } from './types';
import { routes } from './routes';

type ApiApp = Hono<{ Bindings: Env }>;
type JsonContent = { content?: { 'application/json'?: { schema: z.ZodObject } } };
interface EndpointSchema {
  summary: string;
  request?: {
    params?: z.ZodObject;
    query?: z.ZodObject;
    body?: JsonContent;
  };
  responses: Record<string, JsonContent | { description: string }>;
}

export function mountMcp(app: ApiApp) {
  const tools = routes.map(({ method, path, endpoint, tool }) => {
    const { schema }: { schema: EndpointSchema } = new endpoint({
      router: app,
      route: path,
      urlParams: path.includes(':id') ? ['id'] : [],
    });
    const request = schema.request;
    const body = request?.body?.content?.['application/json']?.schema;
    const success = Object.entries(schema.responses).find(([status]) =>
      status.startsWith('2'),
    )?.[1];
    const outputSchema =
      success && 'content' in success ? success.content?.['application/json']?.schema : undefined;
    const inputSchema = z.strictObject({
      ...request?.query?.shape,
      ...request?.params?.shape,
      ...(body && { body }),
    });
    return { method, path, tool, description: schema.summary, inputSchema, outputSchema };
  });

  app.all('/mcp', (c) => {
    const handler = createMcpHandler(
      () => {
        const server = new McpServer({ name: 'invoice-api', version: '1.0.0' });
        for (const { method, path, tool, description, inputSchema, outputSchema } of tools) {
          server.registerTool(
            tool,
            {
              description,
              inputSchema,
              outputSchema,
              annotations: {
                readOnlyHint: method === 'get',
                destructiveHint:
                  ['patch', 'put', 'delete'].includes(method) ||
                  tool === 'issue_invoice' ||
                  tool === 'record_payment',
                openWorldHint: false,
              },
            },
            (args: Record<string, unknown>) => callEndpoint(app, c, method, path, args),
          );
        }
        return server;
      },
      { corsOptions: false },
    );
    return handler(c.req.raw, c.env, c.executionCtx as ExecutionContext);
  });
}

async function callEndpoint(
  app: ApiApp,
  c: AppContext,
  method: string,
  path: string,
  args: Record<string, unknown>,
): Promise<import('@modelcontextprotocol/server').CallToolResult> {
  // Dispatch in-process so each tool uses the REST handler's validation,
  // transaction boundaries, error mapping, and trusted execution context.
  const { id, body, ...query } = args;
  if (id === '.' || id === '..') {
    return { isError: true, content: [{ type: 'text', text: 'Invalid resource ID' }] };
  }
  const url = new URL(
    path.replace(':id', () => encodeURIComponent(String(id))),
    c.req.url,
  );
  for (const [key, value] of Object.entries(query)) {
    url.searchParams.set(key, String(value));
  }
  const response = await app.request(
    url.href,
    {
      method: method.toUpperCase(),
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    },
    c.env,
    c.executionCtx,
  );
  if (!response.ok) {
    return {
      isError: true,
      content: [{ type: 'text', text: `HTTP ${response.status}: ${await response.text()}` }],
    };
  }
  if (response.status === 204) {
    return { content: [{ type: 'text', text: 'Product deleted' }] };
  }
  const result = await response.json<Record<string, unknown>>();
  return {
    structuredContent: result,
    content: [{ type: 'text', text: JSON.stringify(result) }],
  };
}
