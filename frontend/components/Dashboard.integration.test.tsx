// @vitest-environment node
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFile, readdir } from 'node:fs/promises';
import { Miniflare, Log, LogLevel } from 'miniflare';
import { buildWorker } from '../../scripts/worker-bundle.mjs';
import { api } from '../lib/api';
import Dashboard from './Dashboard';

let worker: Miniflare;
beforeAll(async () => {
  worker = new Miniflare({
    workers: [
      {
        config: {
          name: 'dashboard-test',
          compatibilityDate: '2026-11-04',
          access: { dev: { aud: 'dashboard-test', identity: { email: 'test@example.invalid' } } },
          manifest: {
            mainModule: 'index.js',
            modules: { 'index.js': { type: 'esm', contents: await buildWorker() } },
          },
          env: { invoicer: { type: 'd1', id: 'dashboard-test' } },
        },
      },
    ],
    log: new Log(LogLevel.ERROR),
  });
  const db = await worker.getD1Database('invoicer');
  for (const file of (await readdir('migrations')).filter((file) => file.endsWith('.sql')).sort()) {
    const sql = (await readFile(`migrations/${file}`, 'utf8')).replace(/--[^\n]*/g, '');
    await db.batch(
      sql
        .split(';')
        .map((sql) => sql.trim())
        .filter(Boolean)
        .map((sql) => db.prepare(sql)),
    );
  }
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) =>
    worker.dispatchFetch(new URL(String(input), 'http://localhost'), init),
  );
});
afterAll(async () => {
  vi.restoreAllMocks();
  await worker?.dispose();
});

it('persists English-only company setup, an inline customer, and a rounded draft through the real D1 API', async () => {
  location.hash = '#settings';
  const view = render(<Dashboard />);
  await screen.findByRole('button', { name: 'Save company settings' });
  fireEvent.change(screen.getByLabelText('Company name · English'), {
    target: { value: 'Studio & Co' },
  });
  await userEvent.click(screen.getByRole('button', { name: 'Add bank transfer' }));
  for (const [label, value] of Object.entries({
    'Private nickname · optional': 'Operating account',
    'Bank · Bulgarian · optional': 'Тестова банка',
    Bank: 'Test Bank',
    IBAN: 'BG1234',
    'BIC/SWIFT': 'TESTBIC',
  })) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  const transfer = 'Bank transfer · Operating account · BG1234';
  await userEvent.selectOptions(screen.getByLabelText('Default payment method'), transfer);
  await userEvent.click(screen.getByRole('button', { name: 'Save company settings' }));
  await screen.findByRole('button', { name: 'Save changes' });
  location.hash = '#invoices';
  fireEvent(window, new HashChangeEvent('hashchange'));
  await userEvent.click(await screen.findByRole('button', { name: 'New invoice' }));
  fireEvent.change(screen.getByLabelText('Description · English'), {
    target: { value: 'Design services' },
  });
  fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '1.5' } });
  fireEvent.change(screen.getByLabelText('Unit price · EUR'), { target: { value: '0.67' } });
  await userEvent.selectOptions(
    screen.getByRole('combobox', { name: 'Customer' }),
    '+ Add a new customer',
  );
  await userEvent.type(screen.getByLabelText('Name · English'), 'Customer');
  await userEvent.click(
    within(screen.getByRole('dialog')).getByRole('button', { name: 'Add customer' }),
  );
  await screen.findByRole('button', { name: 'Create invoice' });
  expect(
    (screen.getByLabelText('Payment method') as HTMLSelectElement).selectedOptions[0]?.textContent,
  ).toBe(transfer);
  await userEvent.click(screen.getByRole('button', { name: 'Create invoice' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.getByText('0000000001')).toBeTruthy();
  const response = await worker.dispatchFetch('http://localhost/api/invoices');
  const { invoices } = await response.json();
  expect(invoices).toHaveLength(1);
  expect(invoices[0].total).toBe(1.01);
  expect(invoices[0].items[0].description).toEqual({ en: 'Design services', bg: null });
  const customers = await (await worker.dispatchFetch('http://localhost/api/customers')).json();
  expect(customers.customers[0].name).toEqual({ en: 'Customer', bg: null });
  view.unmount();
  render(<Dashboard />);
  await screen.findByText('0000000001');
  expect(screen.getByText('Studio & Co')).toBeTruthy();
  expect(screen.getByText('€1.01')).toBeTruthy();
  await userEvent.click(screen.getByText('0000000001'));
  for (const text of ['Bank transfer', 'Bank: Test Bank', 'IBAN: BG1234', 'BIC/SWIFT: TESTBIC']) {
    expect(screen.getByText(text)).toBeTruthy();
  }
  expect(screen.getByText('Тестова банка')).toBeTruthy();
  expect(screen.queryByText(/Operating account/)).toBeNull();
  expect(invoices[0].paymentMethod).not.toHaveProperty('nickname');
  const printTitles: string[] = [];
  const print = vi.spyOn(window, 'print').mockImplementation(() => {
    printTitles.push(document.title);
    window.dispatchEvent(new window.Event('afterprint'));
  });
  await userEvent.click(screen.getByRole('button', { name: 'Print / save PDF' }));
  expect(print).toHaveBeenCalledOnce();
  await userEvent.click(screen.getByRole('button', { name: 'Print / save PDF · BG' }));
  expect(print).toHaveBeenCalledTimes(2);
  expect(document.querySelectorAll('.print-invoice[lang=bg]')).toHaveLength(2);
  expect(screen.getByText('ЧЕРНОВА · ОРИГИНАЛ')).toBeTruthy();
  expect(screen.getByText('ЧЕРНОВА · КОПИЕ')).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Print / save PDF' }));
  expect(document.querySelectorAll('.print-invoice[lang=en]')).toHaveLength(2);
  expect(screen.getByText('DRAFT ORIGINAL')).toBeTruthy();
  expect(screen.getByText('DRAFT COPY')).toBeTruthy();
  await userEvent.click(
    screen.getByRole('button', { name: 'Print / save PDF · EN original only' }),
  );
  expect(print).toHaveBeenCalledTimes(4);
  expect(document.querySelectorAll('.print-invoice[lang=en]')).toHaveLength(1);
  expect(screen.getByText('DRAFT ORIGINAL')).toBeTruthy();
  expect(screen.queryByText('DRAFT COPY')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Print / save PDF' }));
  expect(document.querySelectorAll('.print-invoice[lang=en]')).toHaveLength(2);
  expect(printTitles).toEqual(['001-en-both', '001-bg-both', '001-en-both', '001', '001-en-both']);
  expect(document.title).toBe('Ledger — Invoices');
});

it('edits a customer and draft, then locks the issued invoice', async () => {
  await api.saveSettings({ companyName: { en: 'Studio' }, currency: 'EUR' });
  const customer = await api.createCustomer({
    name: { en: 'Original', bg: 'Клиент' },
    address: { en: 'Main Street' },
  });
  const previous = await api.createCustomer({ name: { en: 'Previous' } });
  const draft = await api.createInvoice({
    customerId: previous.id,
    issueDate: '2026-10-30',
    paymentMethodId: 'cash',
    items: [
      {
        description: { en: 'Development', bg: '' },
        quantity: 1,
        unitPrice: 50,
        taxRate: 20,
      },
    ],
  });
  const click = async (name: string) =>
    userEvent.click(await screen.findByRole('button', { name }));
  location.hash = '#customers';
  const view = render(<Dashboard />);
  await click('Original');
  expect(screen.getByDisplayValue('Main Street')).toBeTruthy();
  fireEvent.change(screen.getByDisplayValue('Original'), { target: { value: 'Renamed' } });
  await click('Save changes');
  await screen.findByRole('button', { name: 'Renamed' });
  expect((await api.customers()).find((c) => c.id === customer.id)?.name).toEqual({
    en: 'Renamed',
    bg: 'Клиент',
  });
  location.hash = '#invoices';
  fireEvent(window, new HashChangeEvent('hashchange'));
  const number = draft.invoiceNumber!;
  await click(number);
  await click('Edit draft');
  await userEvent.selectOptions(screen.getByLabelText('Customer'), customer.id);
  await click('Save changes');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  const updated = (await api.invoices()).find((invoice) => invoice.id === draft.id);
  expect(updated?.customerId).toBe(customer.id);
  expect(updated?.items).toEqual(draft.items);
  expect(updated?.paymentMethod).toEqual(draft.paymentMethod);
  await click(number);
  await click('Edit draft');
  expect(screen.getByDisplayValue('Development')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '2' } });
  expect(within(screen.getByRole('dialog')).getByText('€120.00')).toBeTruthy();
  await click('Save changes');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await click(`Issue invoice ${number}`);
  await click('Cancel');
  await click('Issue invoice');
  await click('Confirm issue');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  const status = screen.getByRole('button', { name: `Status of invoice ${number}` });
  expect(status.textContent).toBe('ISSUED');
  await userEvent.click(status);
  await userEvent.click(screen.getByRole('menuitemradio', { name: 'PAID' }));
  expect(screen.getByText('This records a payment of €120.00.')).toBeTruthy();
  await click('Confirm change');
  await waitFor(() => expect(status.textContent).toBe('PAID'));
  await userEvent.click(status);
  await userEvent.click(screen.getByRole('menuitemradio', { name: 'ISSUED' }));
  expect(
    screen.getByText('This will permanently remove the recorded payments totaling €120.00.'),
  ).toBeTruthy();
  await click('Cancel');
  expect(status.textContent).toBe('PAID');
  await userEvent.click(status);
  await userEvent.click(screen.getByRole('menuitemradio', { name: 'ISSUED' }));
  await click('Confirm change');
  await waitFor(() => expect(status.textContent).toBe('ISSUED'));
  view.unmount();
  render(<Dashboard />);
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  await click(`Print invoice ${number}`);
  expect(print).toHaveBeenCalledOnce();
  expect(screen.getByText('ORIGINAL')).toBeTruthy();
  expect(screen.getByText('COPY')).toBeTruthy();
  const detail = within(screen.getByRole('dialog'));
  expect(detail.getByText('Renamed', { selector: '.detail-screen strong' })).toBeTruthy();
  expect(detail.getByText('€120.00', { selector: 'strong' })).toBeTruthy();
  expect(detail.queryByRole('button', { name: 'Edit draft' })).toBeNull();
  expect(detail.queryByRole('button', { name: 'Issue invoice' })).toBeNull();
  await click('Close');
  await click(`Print original invoice ${number} in English`);
  expect(print).toHaveBeenCalledTimes(2);
  expect(screen.getByText('ORIGINAL')).toBeTruthy();
  expect(screen.queryByText('COPY')).toBeNull();
  await click('Close');
  await click(`Print invoice ${number} in Bulgarian`);
  expect(print).toHaveBeenCalledTimes(3);
  expect(screen.getByText('ОРИГИНАЛ')).toBeTruthy();
  expect(screen.getByText('КОПИЕ')).toBeTruthy();
  await click('Close');
  await click(`Delete invoice ${number}`);
  await click('Cancel');
  await click('Delete invoice');
  await click('Confirm deletion');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.queryByText(number)).toBeNull();
  expect((await api.invoices()).some((i) => i.id === draft.id)).toBe(false);
});

it('creates a bilingual product, edits its price and uses the selected currency on an invoice', async () => {
  await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ companyName: { en: 'Studio' }, currency: 'EUR' }),
  });
  const response = await fetch('/api/customers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: { en: 'Catalog customer' } }),
  });
  const { customer } = await response.json();
  location.hash = '#products';
  render(<Dashboard />);
  await userEvent.click(await screen.findByRole('button', { name: 'Add product' }));
  await userEvent.type(screen.getByLabelText('Name · English'), 'Consulting');
  await userEvent.type(screen.getByLabelText(/Name · Bulgarian/), 'Консултация');
  await userEvent.click(screen.getByRole('button', { name: 'Save product' }));
  expect((await screen.findByRole('alert')).textContent).toContain('at least one price');
  await userEvent.type(screen.getByLabelText(/Price · EUR/), '10');
  await userEvent.type(screen.getByLabelText(/Price · USD/), '12');
  await userEvent.click(screen.getByRole('button', { name: 'Save product' }));
  await userEvent.click(await screen.findByRole('button', { name: 'Consulting' }));
  const name = within(screen.getByRole('group', { name: 'Name' }));
  expect(name.getByLabelText('Name · English')).toMatchObject({
    value: 'Consulting',
    required: true,
  });
  expect(name.getByLabelText(/Name · Bulgarian/)).toMatchObject({
    value: 'Консултация',
    required: false,
  });
  fireEvent.change(screen.getByLabelText(/Price · USD/), { target: { value: '13' } });
  await userEvent.click(screen.getByRole('button', { name: 'Save product' }));
  await screen.findByText('$13.00');
  location.hash = '#invoices';
  fireEvent(window, new HashChangeEvent('hashchange'));
  await userEvent.click(await screen.findByRole('button', { name: 'New invoice' }));
  await userEvent.selectOptions(screen.getByLabelText('Customer'), customer.id);
  await userEvent.selectOptions(screen.getByLabelText('Product'), 'Consulting');
  expect(screen.getByLabelText('Description · English')).toMatchObject({
    value: 'Consulting',
    readOnly: true,
  });
  expect(screen.getByLabelText(/Description · Bulgarian/)).toMatchObject({
    value: 'Консултация',
    readOnly: true,
  });
  expect((screen.getByLabelText('Unit price · EUR') as HTMLInputElement).value).toBe('10');
  await userEvent.selectOptions(screen.getByLabelText('Invoice currency'), 'USD');
  expect((screen.getByLabelText('Unit price · USD') as HTMLInputElement).value).toBe('13');
  fireEvent.change(screen.getByLabelText('Unit price · USD'), { target: { value: '9.5' } });
  await userEvent.click(screen.getByRole('button', { name: 'Create invoice' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  const { invoices } = await (await fetch('/api/invoices')).json();
  const draft = invoices.find(
    (invoice: { customerId: string }) => invoice.customerId === customer.id,
  );
  expect(draft.products[0]).toMatchObject({
    productId: expect.any(String),
    price: 9.5,
    currency: 'USD',
    name: { en: 'Consulting', bg: 'Консултация' },
  });
  const { product } = await (await fetch(`/api/products/${draft.products[0].productId}`)).json();
  expect(product.prices).toEqual(expect.arrayContaining([{ currency: 'USD', price: 13 }]));
});
