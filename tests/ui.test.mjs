import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspace, settings } from './ui-harness.mjs';

test('missing settings permits records and customer creation while showing company setup', async () => {
  const ui = workspace();
  await ui.run('load()');
  assert.equal(ui.run('state.loaded'), true);
  assert.equal(ui.node('#setup-notice').hidden, false);
  assert.equal(ui.node('#load-error').hidden, true);
  ui.run("location.hash = '#customers'; navigate()");
  assert.match(ui.node('#table-container').innerHTML, /Alice/);
  assert.equal(ui.node('#primary-action').disabled, false);
  ui.run("showEditor('customer')");
  assert.equal(ui.node('#editor').open, true);
});

test('a settings server failure remains a load error', async () => {
  const ui = workspace({ settingsStatus: 500 });
  await ui.run('load()');
  assert.equal(ui.node('#load-error').hidden, false);
  assert.equal(ui.run('state.loaded'), false);
});

test('first-time settings save uses PUT, normalizes fields, and survives reload', async () => {
  const ui = workspace();
  await ui.run('load()');
  ui.run("showEditor('invoice')");
  assert.equal(ui.run('location.hash'), '#settings');
  assert.equal(ui.node('#editor').open, false);
  ui.run('navigate()');
  await ui.submit(ui.values);
  const request = ui.requests.find((request) => request.method === 'PUT');
  assert.deepEqual(JSON.parse(request.body), settings);
  assert.equal(ui.node('#company-name').textContent, 'Studio & Co');
  assert.equal(ui.node('#settings-error').hidden, true);
  assert.equal(ui.node('#settings-save').textContent, 'Save changes');
  await ui.run('load()');
  assert.equal(ui.run('state.settings.companyName.en'), 'Studio & Co');
  assert.match(ui.node('#settings-form-content').innerHTML, /Studio &amp; Co/);
  assert.equal(ui.node('#setup-notice').hidden, true);
});

test('failed settings save keeps form values and displays the error', async () => {
  const ui = workspace({ settingsStatus: 200 });
  await ui.run('load()');
  ui.run("location.hash = '#settings'; navigate()");
  const form = ui.node('#settings-form-content').innerHTML;
  ui.setSaveStatus(500);
  await ui.submit({ ...ui.values, 'company-name-en': 'Changed company' });
  assert.equal(ui.node('#settings-error').hidden, false);
  assert.match(ui.node('#settings-error').textContent, /Unable to save/);
  assert.equal(ui.node('#settings-form-content').innerHTML, form);
  assert.equal(ui.run('state.settings.companyName.en'), 'Studio & Co');
  assert.equal(ui.node('#settings-save').disabled, false);
});

test('blank names and invalid currency are rejected before sending settings', async () => {
  const ui = workspace();
  await ui.run('load()');
  ui.run("location.hash = '#settings'; navigate()");
  await ui.submit({ ...ui.values, 'company-name-bg': '  ' });
  assert.match(ui.node('#settings-error').textContent, /both languages/);
  await ui.submit({ ...ui.values, currency: 'EU' });
  assert.match(ui.node('#settings-error').textContent, /three-letter/);
  assert.equal(
    ui.requests.some((request) => request.method === 'PUT'),
    false,
  );
});

test('loads every customer page instead of truncating the picker to the API default', async () => {
  const first = Array.from({ length: 100 }, (_, index) => ({
    id: `c-${index}`,
    name: { en: `Customer ${index}`, bg: 'Клиент' },
  }));
  const ui = workspace({
    pages: {
      '/api/customers?limit=100&offset=0': { customers: first, total: 101 },
      '/api/customers?limit=100&offset=100': {
        customers: [{ id: 'last', name: { en: 'Last customer', bg: 'Клиент' } }],
        total: 101,
      },
    },
  });
  await ui.run('load()');
  assert.equal(ui.run('state.customers.length'), 101);
  assert(ui.requests.some((request) => request.path === '/api/customers?limit=100&offset=100'));
  ui.run("location.hash = '#customers'; navigate()");
  assert.match(ui.node('#table-container').innerHTML, /Last customer/);
});

test('summary excludes drafts, includes partial payments, and keeps currencies separate', () => {
  const ui = workspace();
  const invoices = [
    { currency: 'EUR', status: 'draft', total: 500, paidTotal: 0, outstandingTotal: 500 },
    { currency: 'EUR', status: 'issued', total: 100, paidTotal: 25, outstandingTotal: 75 },
    { currency: 'USD', status: 'paid', total: 20, paidTotal: 20, outstandingTotal: 0 },
  ];
  ui.run(`state.invoices = ${JSON.stringify(invoices)}`);
  const totals = ui.run('invoiceSummary(state.invoices)');
  assert.equal(totals.get('EUR').invoiced, 10000);
  assert.equal(totals.get('EUR').outstanding, 7500);
  assert.equal(totals.get('EUR').paid, 2500);
  assert.equal(totals.get('USD').invoiced, 2000);
  assert.equal(totals.get('USD').outstanding, 0);
});

test('invoice details use saved customer snapshots, stored tax-inclusive totals, and invoice currency', () => {
  const ui = workspace();
  ui.run(`state.invoices = [{ id: 'invoice-1', customerId: 'customer-1', status: 'issued', currency: 'USD', total: 12,
    customer: { name: { en: 'Original name', bg: 'Име' }, address: { en: 'Original address', bg: null } },
    items: [{ description: { en: 'Consulting', bg: 'Консултация' }, quantity: 1, unitPrice: 10, total: 12 }] }];
    state.customers = [{ id: 'customer-1', name: { en: 'Changed name' }, address: { en: 'Changed address' } }];
    showInvoice('invoice-1');`);
  const html = ui.node('#form-content').innerHTML;
  assert.match(html, /Original name/);
  assert.match(html, /Original address/);
  assert.doesNotMatch(html, /Changed name|Changed address|€/);
  assert.match(html, /\$12\.00/);
});

test('draft preview uses half-up minor-unit rounding and tolerates incomplete input', () => {
  const ui = workspace();
  assert.equal(ui.run('totalFor([{ unitPrice: 0.67, quantity: 1.5 }])'), 1.01);
  assert.equal(ui.run('totalFor([{ unitPrice: 10, quantity: NaN }])'), 0);
});
