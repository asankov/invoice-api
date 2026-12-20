import { OpenAPIRoute } from 'chanfana';
import { z } from 'zod';
import { type AppContext, ErrorResponses, IdParams, Invoice } from '../types';
import { changeInvoiceStatus } from '../db/storage';

export class ChangeInvoiceStatus extends OpenAPIRoute {
  schema = {
    tags: ['Invoices'],
    summary: 'Change an invoice status',
    request: {
      params: IdParams,
      body: {
        content: {
          'application/json': {
            schema: z.object({
              status: z.enum(['draft', 'issued', 'paid']),
              revision: z.number().int().nonnegative(),
            }),
          },
        },
      },
    },
    responses: {
      ...ErrorResponses,
      '200': {
        description: 'Updated invoice',
        content: { 'application/json': { schema: z.object({ invoice: Invoice }) } },
      },
    },
  };
  async handle(c: AppContext) {
    const data = await this.getValidatedData<typeof this.schema>();
    return c.json({
      invoice: await changeInvoiceStatus(
        c.env.invoicer,
        data.params.id,
        data.body.status,
        data.body.revision,
      ),
    });
  }
}
