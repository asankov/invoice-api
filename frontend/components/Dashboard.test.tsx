import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Dashboard from './Dashboard';
import type { Customer, Invoice, Settings } from '../lib/types';

const settings: Settings = {
  paymentMethods: { defaultId: 'cash', bankTransfers: [] },
  nextInvoiceNumber: 1,
  companyName: { en: 'Studio & Co', bg: 'Студио' },
  currency: 'EUR',
};
const customer: Customer = {
  id: 'customer-1',
  name: { en: 'Customer', bg: 'Клиент' },
  address: { en: 'Current address' },
  createdAt: '',
  updatedAt: '',
};
function invoice(extra: Partial<Invoice> = {}): Invoice {
  return {
    paymentMethod: { type: 'cash' },
    id: 'invoice-1',
    customerId: customer.id,
    status: 'draft',
    invoiceNumber: null,
    currency: 'EUR',
    issueDate: null,
    dueDate: null,
    notes: null,
    subtotal: 1.01,
    tax: 0,
    total: 1.01,
    paidTotal: 0,
    outstandingTotal: 1.01,
    items: [
      {
        id: 'line-1',
        position: 0,
        productId: null,
        currency: 'EUR',
        description: { en: 'Design services', bg: 'Дизайн услуги' },
        quantity: 1.5,
        unitPrice: 0.67,
        taxRate: 0,
        subtotal: 1.01,
        tax: 0,
        total: 1.01,
      },
    ],
    products: [],
    customer: null,
    company: null,
    createdAt: '',
    updatedAt: '',
    revision: 1,
    ...extra,
  };
}
const json = (data: object, status = 200) => new Response(JSON.stringify(data), { status });
function mockApi({
  settingsStatus = 200,
  invoices = [] as Invoice[],
  customers = [] as Customer[],
  saveStatus = 200,
} = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    if (init?.method === 'PUT') {
      return json(
        saveStatus === 200
          ? { settings: JSON.parse(String(init.body)) }
          : { error: 'Unable to save settings' },
        saveStatus,
      );
    }
    if (init?.method === 'POST' && url === '/api/customers') {
      return json({ customer: { ...customer, ...JSON.parse(String(init.body)) } }, 201);
    }
    if (init?.method === 'POST' && url === '/api/invoices') {
      return json({ invoice: invoice() }, 201);
    }
    if (url.startsWith('/api/products?')) {
      return json({ products: [], total: 0 });
    }
    if (url === '/api/settings') {
      return json(
        settingsStatus === 200 ? { settings } : { error: 'Missing settings' },
        settingsStatus,
      );
    }
    const params = new URL(url, 'http://localhost').searchParams;
    const offset = Number(params.get('offset'));
    const key = url.startsWith('/api/invoices') ? 'invoices' : 'customers';
    const rows = key === 'invoices' ? invoices : customers;
    return json({
      [key]: rows.slice(offset, offset + 100),
      total: rows.length,
      offset,
      limit: 100,
    });
  });
}
async function loaded() {
  await screen.findByRole('heading', { name: 'Invoices' });
  await waitFor(() => expect(screen.queryByText('Loading your workspace…')).toBeNull());
}
async function companyForm() {
  fireEvent(window, new HashChangeEvent('hashchange'));
  await screen.findByRole('button', { name: 'Save company settings' });
}
beforeEach(() => {
  vi.restoreAllMocks();
  location.hash = '';
});

describe('Astro dashboard island', () => {
  it('shows both customer languages and requires the English name', async () => {
    const fetch = mockApi();
    render(<Dashboard />);
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: 'New invoice' }));
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Customer' }),
      '+ Add a new customer',
    );
    expect(screen.queryByRole('button', { name: 'BG' })).toBeNull();
    expect((screen.getByLabelText('Name · English') as HTMLInputElement).required).toBe(true);
    const bg = screen.getByRole('textbox', { name: /Name · Bulgarian/ }) as HTMLInputElement;
    expect(bg.required).toBe(false);
    await userEvent.type(bg, 'Клиент');
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Add customer' }),
    );
    expect(
      (screen.getByLabelText('Name · English') as HTMLInputElement).validity.valueMissing,
    ).toBe(true);
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
    await userEvent.type(screen.getByRole('textbox', { name: 'Name · English' }), 'Customer');
    fireEvent.change(screen.getByLabelText(/Address · English/), {
      target: { value: 'Main St\n\n  Floor 2' },
    });
    fireEvent.change(screen.getByLabelText(/Address · Bulgarian/), {
      target: { value: 'София\nЕтаж 2' },
    });
    expect(
      (screen.getByRole('textbox', { name: /Name · Bulgarian/ }) as HTMLInputElement).value,
    ).toBe('Клиент');
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Add customer' }),
    );
    await screen.findByRole('button', { name: 'Create invoice' });
    const request = fetch.mock.calls.find(
      ([url, init]) => url === '/api/customers' && init?.method === 'POST',
    );
    expect(JSON.parse(String(request?.[1]?.body)).name).toEqual({ en: 'Customer', bg: 'Клиент' });
    expect(JSON.parse(String(request?.[1]?.body)).address).toEqual({
      en: 'Main St\n\n  Floor 2',
      bg: 'София\nЕтаж 2',
    });
  });

  it('preserves invoice descriptions in both languages when adding lines', async () => {
    mockApi({ customers: [customer] });
    render(<Dashboard />);
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: 'New invoice' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Description · English' }), 'Design');

    await userEvent.type(
      screen.getByRole('textbox', { name: /Description · Bulgarian/ }),
      'Дизайн',
    );
    await userEvent.click(screen.getByRole('button', { name: '+ Add line item' }));
    expect(screen.getAllByRole('textbox', { name: /Description · Bulgarian/ })).toHaveLength(2);
    expect(
      (screen.getAllByRole('textbox', { name: 'Description · English' })[0] as HTMLInputElement)
        .value,
    ).toBe('Design');
    expect(
      (screen.getAllByRole('textbox', { name: /Description · Bulgarian/ })[0] as HTMLInputElement)
        .value,
    ).toBe('Дизайн');
  });

  it('requires an English company name and accepts an empty Bulgarian name', async () => {
    const fetch = mockApi({ settingsStatus: 404 });
    location.hash = '#settings';
    render(<Dashboard />);
    await screen.findByRole('button', { name: 'Save company settings' });
    expect((screen.getByLabelText('Company name · English') as HTMLInputElement).required).toBe(
      true,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Save company settings' }));
    expect(
      (screen.getByLabelText('Company name · English') as HTMLInputElement).validity.valueMissing,
    ).toBe(true);
    await userEvent.type(
      screen.getByRole('textbox', { name: 'Company name · English' }),
      'Company',
    );
    fireEvent.change(screen.getByLabelText(/Company address · English/), {
      target: { value: 'Main St\n\n  Floor 2' },
    });
    fireEvent.change(screen.getByLabelText(/Company address · Bulgarian/), {
      target: { value: 'София\nЕтаж 2' },
    });
    expect(
      (screen.getByRole('textbox', { name: /Company name · Bulgarian/ }) as HTMLInputElement)
        .required,
    ).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Save company settings' }));
    await screen.findByRole('button', { name: 'Save changes' });
    const request = fetch.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(request?.[1]?.body)).companyName).toEqual({ en: 'Company', bg: '' });
    expect(JSON.parse(String(request?.[1]?.body)).companyAddress).toEqual({
      en: 'Main St\n\n  Floor 2',
      bg: 'София\nЕтаж 2',
    });
  });

  it('handles first-time company setup and saves bilingual settings with nullable addresses', async () => {
    const fetch = mockApi({ settingsStatus: 404 });
    render(<Dashboard />);
    await loaded();
    expect(screen.getByRole('link', { name: 'Set up company' })).toBeTruthy();
    location.hash = '#settings';
    await companyForm();
    fireEvent.change(screen.getByLabelText('Company name · English'), {
      target: { value: 'Studio & Co' },
    });
    fireEvent.change(screen.getByLabelText(/Company name · Bulgarian/), {
      target: { value: 'Студио' },
    });
    fireEvent.change(screen.getByLabelText('Next invoice number'), { target: { value: '250' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save company settings' }));
    await screen.findByRole('button', { name: 'Save changes' });
    const request = fetch.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(request?.[1]?.body))).toEqual({
      ...settings,
      nextInvoiceNumber: 250,
      companyAddress: { en: null, bg: null },
      companyNumber: null,
    });
    expect(screen.getByText('Studio & Co')).toBeTruthy();
  });
  it('shows load failures and lets the user retry', async () => {
    mockApi({ settingsStatus: 500 });
    render(<Dashboard />);
    await screen.findByRole('alert');
    mockApi();
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await loaded();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('keeps entered settings and displays API errors on failed saves', async () => {
    mockApi({ saveStatus: 500 });
    location.hash = '#settings';
    render(<Dashboard />);
    await screen.findByRole('button', { name: 'Save changes' });
    fireEvent.change(screen.getByLabelText('Company name · English'), {
      target: { value: 'Changed' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Unable to save settings');
    expect((screen.getByLabelText('Company name · English') as HTMLInputElement).value).toBe(
      'Changed',
    );
    expect(screen.getByRole('button', { name: 'Save changes' }).hasAttribute('disabled')).toBe(
      false,
    );
  });
  it('rejects a whitespace-only English name before sending settings', async () => {
    const fetch = mockApi();
    location.hash = '#settings';
    render(<Dashboard />);
    await screen.findByRole('button', { name: 'Save changes' });
    fireEvent.change(screen.getByLabelText('Company name · English'), {
      target: { value: '   ' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect((await screen.findByRole('alert')).textContent).toContain('English');
    expect(fetch.mock.calls.some(([, init]) => init?.method === 'PUT')).toBe(false);
  });

  it('adds and removes invoice lines while preserving the remaining values', async () => {
    mockApi({ customers: [customer] });
    render(<Dashboard />);
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: 'New invoice' }));
    fireEvent.change(screen.getByLabelText('Description · English'), {
      target: { value: 'First line' },
    });
    await userEvent.click(screen.getByRole('button', { name: '+ Add line item' }));
    fireEvent.change(screen.getAllByLabelText('Description · English')[1]!, {
      target: { value: 'Second line' },
    });
    await userEvent.click(screen.getByRole('button', { name: 'Remove line item 1' }));
    expect((screen.getByLabelText('Description · English') as HTMLInputElement).value).toBe(
      'Second line',
    );
    expect(
      screen.getByRole('button', { name: 'Remove line item 1' }).hasAttribute('disabled'),
    ).toBe(true);
  });

  it('loads all API pages and searches Bulgarian customer names', async () => {
    const customers = Array.from({ length: 101 }, (_, index) => ({
      ...customer,
      id: `c-${index}`,
      name: { en: `Customer ${index}`, bg: `Клиент ${index}` },
    }));
    const fetch = mockApi({ customers });
    location.hash = '#customers';
    render(<Dashboard />);
    await screen.findByText('Customer 100');
    expect(
      fetch.mock.calls.some(([url]) => String(url).includes('customers?limit=100&offset=100')),
    ).toBe(true);
    await userEvent.type(screen.getByRole('searchbox'), 'Клиент 100');
    expect(screen.getByText('1 of 101 customers')).toBeTruthy();
    expect(screen.getByText('Customer 100')).toBeTruthy();
  });
  it('shows status-appropriate row actions and protects invoices with payments', async () => {
    mockApi({
      invoices: [
        invoice({ id: 'draft', invoiceNumber: '0001' }),
        invoice({ id: 'issued', invoiceNumber: '0002', status: 'issued' }),
        invoice({ id: 'paid', invoiceNumber: '0003', status: 'paid', paidTotal: 1.01 }),
      ],
      customers: [customer],
    });
    render(<Dashboard />);
    await loaded();
    expect(screen.getByRole('button', { name: 'Issue invoice 0001' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Print invoice 0001' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Print invoice 0002' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Print invoice 0003' })).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Delete invoice 0003' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Delete invoice 0002' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });
  it('opens the status menu and supports keyboard navigation', async () => {
    mockApi({ invoices: [invoice({ invoiceNumber: '0001' })], customers: [customer] });
    render(<Dashboard />);
    await loaded();
    const trigger = screen.getByRole('button', { name: 'Status of invoice 0001' });
    await userEvent.click(trigger);
    expect(screen.getByRole('menuitemradio', { name: 'DRAFT' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'DRAFT' }));
    await userEvent.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: 'ISSUED' }));
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
  it('filters invoices and uses frozen customer details, stored tax totals, and invoice currency', async () => {
    const issued = invoice({
      status: 'issued',
      currency: 'USD',
      total: 1.21,
      tax: 0.2,
      outstandingTotal: 0.71,
      paidTotal: 0.5,
      customer: {
        name: { en: 'Snapshot name', bg: 'Име' },
        address: { en: 'Snapshot address\n\n  Floor 2' },
        number: null,
      },
      company: {
        name: { en: 'Supplier' },
        address: { bg: 'София\nЕтаж 2' },
        number: null,
      },
      items: [{ ...invoice().items[0]!, tax: 0.2, taxRate: 20, total: 1.21 }],
    });
    mockApi({ invoices: [issued, invoice({ id: 'draft-2' })], customers: [customer] });
    render(<Dashboard />);
    await loaded();
    const overview = screen.getByRole('region', { name: 'Invoice overview' });
    expect(overview.textContent).toContain('$0.71');
    expect(overview.textContent).toContain('$0.50');
    await userEvent.click(screen.getByRole('button', { name: 'Issued' }));
    expect(screen.getByText('1 of 2 invoices')).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'invoice-1' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Snapshot address\n\n  Floor 2');
    expect(dialog.textContent).toContain('София\nЕтаж 2');
    expect(dialog.textContent).not.toContain('Current address');
    expect(within(dialog).getAllByText('$1.21')).toHaveLength(2);
  });
  it('keeps the customer placeholder unavailable before and after selection', async () => {
    mockApi({ customers: [customer] });
    render(<Dashboard />);
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: 'New invoice' }));
    const select = screen.getByRole('combobox', { name: 'Customer' }) as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(select.options[0]?.disabled).toBe(true);
    expect(select.options[0]?.hidden).toBe(true);
    await userEvent.selectOptions(select, customer.id);
    await userEvent.tab();
    await userEvent.click(select);
    await userEvent.selectOptions(select, '');
    expect(select.value).toBe(customer.id);
  });
  it('preserves invoice input when adding or cancelling an inline customer and sends server-calculated totals', async () => {
    const existing = { ...customer, id: 'existing' };
    const fetch = mockApi({ customers: [existing] });
    render(<Dashboard />);
    await loaded();
    await userEvent.click(screen.getByRole('button', { name: 'New invoice' }));
    const issueDate = screen.getByLabelText('Issue date') as HTMLInputElement;
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    expect(issueDate.value).toBe(today);
    fireEvent.change(issueDate, { target: { value: '2026-10-30' } });
    const select = screen.getByRole('combobox', { name: 'Customer' });
    expect(select.lastElementChild?.textContent).toBe('+ Add a new customer');
    await userEvent.selectOptions(select, existing.id);
    fireEvent.change(screen.getByLabelText('Description · English'), {
      target: { value: 'Design services' },
    });
    fireEvent.change(screen.getByLabelText(/Description · Bulgarian/), {
      target: { value: 'Дизайн услуги' },
    });
    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '1.5' } });
    fireEvent.change(screen.getByLabelText('Unit price · EUR'), { target: { value: '0.67' } });
    expect(within(screen.getByRole('dialog')).getByText('€1.01')).toBeTruthy();
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Customer' }),
      '+ Add a new customer',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Back to invoice' }));
    expect((screen.getByLabelText('Customer') as HTMLSelectElement).value).toBe(existing.id);
    expect((screen.getByLabelText('Quantity') as HTMLInputElement).value).toBe('1.5');
    await userEvent.selectOptions(
      screen.getByRole('combobox', { name: 'Customer' }),
      '+ Add a new customer',
    );
    await userEvent.type(screen.getByLabelText('Name · English'), 'Customer');
    await userEvent.type(screen.getByLabelText(/Name · Bulgarian/), 'Клиент');
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Add customer' }),
    );
    await screen.findByRole('button', { name: 'Create invoice' });
    expect((screen.getByLabelText('Customer') as HTMLSelectElement).value).toBe(customer.id);
    await userEvent.click(screen.getByRole('button', { name: 'Create invoice' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const request = fetch.mock.calls.find(
      ([url, init]) => url === '/api/invoices' && init?.method === 'POST',
    );
    expect(JSON.parse(String(request?.[1]?.body))).toEqual({
      paymentMethodId: 'cash',
      customerId: customer.id,
      issueDate: '2026-10-30',
      items: [
        {
          description: { en: 'Design services', bg: 'Дизайн услуги' },
          quantity: 1.5,
          unitPrice: 0.67,
        },
      ],
    });
    expect(screen.getByText('Draft invoice')).toBeTruthy();
  });
});
