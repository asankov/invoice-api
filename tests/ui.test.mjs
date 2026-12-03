import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = (await readFile(new URL('../public/app.js', import.meta.url), 'utf8')).replace(/load\(\);\s*$/, '');
const settings = { companyName: { en: 'Studio & Co', bg: 'Студио' }, companyAddress: { en: null, bg: null }, companyNumber: null, currency: 'EUR' };
function workspace({ settingsStatus = 404 } = {}) {
  const nodes = new Map();
  const requests = [];
  let savedSettings = settingsStatus === 200 ? settings : null;
  let saveStatus = 200;
  function node(selector) {
    if (!nodes.has(selector)) nodes.set(selector, {
      innerHTML: '', textContent: '', value: '', hidden: false, disabled: false, open: false,
      handlers: {}, classList: { toggle() {} }, setAttribute() {}, removeAttribute() {},
      addEventListener(name, handler) { this.handlers[name] = handler; },
      showModal() { this.open = true; }, close() { this.open = false; },
    });
    return nodes.get(selector);
  }
  const context = vm.createContext({
    document: { querySelector: node, querySelectorAll: () => [] },
    location: { hash: '#invoices' }, window: { addEventListener() {} },
    Intl, console, setTimeout: () => 0, clearTimeout() {},
    FormData: class { constructor(form) { this.values = form.values; } get(key) { return this.values[key]; } },
    fetch: async (path, options = {}) => {
      requests.push({ path, ...options });
      let status = 200;
      let data;
      if (path === '/api/settings') {
        if (options.method === 'PUT') {
          status = saveStatus;
          if (status === 200) savedSettings = JSON.parse(options.body);
          data = status === 200 ? { settings: savedSettings } : { error: 'Unable to save company settings' };
        } else {
          status = savedSettings ? 200 : settingsStatus;
          data = savedSettings ? { settings: savedSettings } : { error: status === 404 ? 'Company settings have not been configured' : 'Database unavailable' };
        }
      } else data = path === '/api/invoices' ? { invoices: [] } : { customers: [{ id: 'customer-1', name: { en: 'Alice', bg: 'Алис' } }] };
      return { ok: status < 400, status, json: async () => data };
    },
  });
  vm.runInContext(source, context);
  const run = code => vm.runInContext(code, context);
  const submit = values => node('#settings-form').handlers.submit({ preventDefault() {}, target: { values } });
  const values = { 'company-name-en': ' Studio & Co ', 'company-name-bg': ' Студио ', 'company-address-en': '', 'company-address-bg': '', 'company-number': '', currency: 'eur' };
  return { node, run, requests, submit, values, setSaveStatus(status) { saveStatus = status; } };
}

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
  const request = ui.requests.find(request => request.method === 'PUT');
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
  assert.equal(ui.requests.some(request => request.method === 'PUT'), false);
});
