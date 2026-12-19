// @vitest-environment node
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFile, readdir } from 'node:fs/promises';
import { Miniflare, Log, LogLevel } from 'miniflare';
import { buildWorker } from '../../scripts/worker-bundle.mjs';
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
    Bank: 'Test Bank',
    IBAN: 'BG1234',
    'BIC/SWIFT': 'TESTBIC',
  })) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  const transfer = 'Bank transfer · Test Bank · BG1234';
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
  const print = vi.spyOn(window, 'print').mockImplementation(() => {});
  await userEvent.click(screen.getByRole('button', { name: 'Print invoice' }));
  expect(print).toHaveBeenCalledOnce();
});
