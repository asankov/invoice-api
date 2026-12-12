import { GetCustomers } from './endpoints/GetCustomers';
import { CreateCustomer } from './endpoints/CreateCustomer';
import { EditCustomer } from './endpoints/EditCustomer';

import { GetDashboard } from './endpoints/GetDashboard';
import { GetInvoices } from './endpoints/GetInvoices';
import { CreateInvoice } from './endpoints/CreateInvoice';
import { GetInvoice } from './endpoints/GetInvoice';
import { EditInvoice } from './endpoints/EditInvoice';
import { IssueInvoice } from './endpoints/IssueInvoice';
import { GetInvoicePdf } from './endpoints/GetInvoicePdf';
import { CreatePayment } from './endpoints/CreatePayment';
import { GetPayments } from './endpoints/GetPayments';
import { GetSettings } from './endpoints/GetSettings';
import { UpdateSettings } from './endpoints/UpdateSettings';
import { GetProducts } from './endpoints/GetProducts';
import { GetProduct } from './endpoints/GetProduct';
import { CreateProduct } from './endpoints/CreateProduct';
import { EditProduct } from './endpoints/EditProduct';
import { DeleteProduct } from './endpoints/DeleteProduct';

export const routes = [
  { method: 'get', path: '/api/dashboard', endpoint: GetDashboard, tool: 'get_dashboard' },
  { method: 'get', path: '/api/customers', endpoint: GetCustomers, tool: 'list_customers' },
  { method: 'post', path: '/api/customers', endpoint: CreateCustomer, tool: 'create_customer' },
  { method: 'patch', path: '/api/customers/:id', endpoint: EditCustomer, tool: 'edit_customer' },
  { method: 'get', path: '/api/products', endpoint: GetProducts, tool: 'list_products' },
  { method: 'post', path: '/api/products', endpoint: CreateProduct, tool: 'create_product' },
  { method: 'get', path: '/api/products/:id', endpoint: GetProduct, tool: 'get_product' },
  { method: 'patch', path: '/api/products/:id', endpoint: EditProduct, tool: 'edit_product' },
  { method: 'delete', path: '/api/products/:id', endpoint: DeleteProduct, tool: 'delete_product' },
  { method: 'get', path: '/api/invoices', endpoint: GetInvoices, tool: 'list_invoices' },
  { method: 'post', path: '/api/invoices', endpoint: CreateInvoice, tool: 'create_invoice_draft' },
  { method: 'get', path: '/api/invoices/:id', endpoint: GetInvoice, tool: 'get_invoice' },
  { method: 'patch', path: '/api/invoices/:id', endpoint: EditInvoice, tool: 'edit_invoice' },
  {
    method: 'post',
    path: '/api/invoices/:id/issue',
    endpoint: IssueInvoice,
    tool: 'issue_invoice',
  },
  {
    method: 'get',
    path: '/api/invoices/:id/pdf',
    endpoint: GetInvoicePdf,
    tool: 'get_invoice_pdf',
  },
  {
    method: 'post',
    path: '/api/invoices/:id/payments',
    endpoint: CreatePayment,
    tool: 'record_payment',
  },
  {
    method: 'get',
    path: '/api/invoices/:id/payments',
    endpoint: GetPayments,
    tool: 'list_payments',
  },
  { method: 'get', path: '/api/settings', endpoint: GetSettings, tool: 'get_settings' },
  { method: 'put', path: '/api/settings', endpoint: UpdateSettings, tool: 'update_settings' },
] as const;
