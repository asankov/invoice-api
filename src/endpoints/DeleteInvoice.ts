import { OpenAPIRoute } from 'chanfana';
import { type AppContext, ErrorResponses, IdParams } from '../types';
import { deleteInvoice } from '../db/storage';

export class DeleteInvoice extends OpenAPIRoute {
  schema = {
    tags: ['Invoices'],
    summary: 'Delete an invoice without recorded payments',
    request: { params: IdParams },
    responses: {
      ...ErrorResponses,
      '204': { description: 'Invoice deleted' },
    },
  };

  async handle(c: AppContext) {
    const data = await this.getValidatedData<typeof this.schema>();
    await deleteInvoice(c.env.invoicer, data.params.id);
    return c.body(null, 204);
  }
}
