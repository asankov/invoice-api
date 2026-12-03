import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = (await readFile(new URL('../public/app.js', import.meta.url), 'utf8')).replace(
  /load\(\);\s*$/,
  '',
);
export const settings = {
  companyName: { en: 'Studio & Co', bg: 'Студио' },
  companyAddress: { en: null, bg: null },
  companyNumber: null,
  currency: 'EUR',
};
export function workspace({ settingsStatus = 404, pages = {}, fetchImpl } = {}) {
  const nodes = new Map();
  const elements = new Map();
  const requests = [];
  let savedSettings = settingsStatus === 200 ? settings : null;
  let saveStatus = 200;
  function node(selector) {
    if (!nodes.has(selector))
      nodes.set(selector, {
        innerHTML: '',
        textContent: '',
        value: '',
        hidden: false,
        disabled: false,
        open: false,
        handlers: {},
        classList: { toggle() {} },
        setAttribute() {},
        removeAttribute() {},
        addEventListener(name, handler) {
          this.handlers[name] = handler;
        },
        showModal() {
          this.open = true;
        },
        close() {
          this.open = false;
        },
      });
    return nodes.get(selector);
  }
  const context = vm.createContext({
    document: { querySelector: node, querySelectorAll: (selector) => elements.get(selector) || [] },
    location: { hash: '#invoices' },
    window: { addEventListener() {} },
    Intl,
    console,
    setTimeout: () => 0,
    clearTimeout() {},
    FormData: class {
      constructor(form) {
        this.values = form.values;
      }
      get(key) {
        return this.values[key];
      }
    },
    fetch: async (path, options = {}) => {
      requests.push({ path, ...options });
      if (fetchImpl) return fetchImpl(path, options);
      let status = 200;
      let data;
      if (path === '/api/settings') {
        if (options.method === 'PUT') {
          status = saveStatus;
          if (status === 200) savedSettings = JSON.parse(options.body);
          data =
            status === 200
              ? { settings: savedSettings }
              : { error: 'Unable to save company settings' };
        } else {
          status = savedSettings ? 200 : settingsStatus;
          data = savedSettings
            ? { settings: savedSettings }
            : {
                error:
                  status === 404
                    ? 'Company settings have not been configured'
                    : 'Database unavailable',
              };
        }
      } else if (pages[path]) {
        data = pages[path];
      } else
        data = path.startsWith('/api/invoices?')
          ? { invoices: [] }
          : { customers: [{ id: 'customer-1', name: { en: 'Alice', bg: 'Алис' } }] };
      return { ok: status < 400, status, json: async () => data };
    },
  });
  vm.runInContext(source, context);
  const run = (code) => vm.runInContext(code, context);
  const submit = (values) =>
    node('#settings-form').handlers.submit({ preventDefault() {}, target: { values } });
  const values = {
    'company-name-en': ' Studio & Co ',
    'company-name-bg': ' Студио ',
    'company-address-en': '',
    'company-address-bg': '',
    'company-number': '',
    currency: 'eur',
  };
  return {
    node,
    elements,
    run,
    requests,
    submit,
    values,
    setSaveStatus(status) {
      saveStatus = status;
    },
  };
}
