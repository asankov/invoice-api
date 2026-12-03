/* Company settings and records are persisted by the API. */
const $ = (selector) => document.querySelector(selector);
const state = {
  invoices: [],
  customers: [],
  currency: 'EUR',
  page: 'invoices',
  filter: 'all',
  query: '',
  loaded: false,
  settings: null,
};
let mode = 'invoice';
let returnToInvoice = false;
let invoiceDraft = null;
let toastTimer;
const escapeHtml = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const money = (value, currency = state.currency) =>
  new Intl.NumberFormat('en', { style: 'currency', currency }).format(value);
const initials = (name) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((s) => s[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
const customerFor = (invoice) => state.customers.find((c) => c.id === invoice.customerId);
const customerName = (invoice) =>
  invoice.customer?.name.en || customerFor(invoice)?.name.en || invoice.customerId;

async function api(path, body, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch(`/api/${path}`, {
    method,
    credentials: 'same-origin',
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  if (response.status === 204) {
    return null;
  }
  const data = await response.json();
  if (!response.ok || data.success === false) {
    const error = new Error(
      data.error ||
        data.errors?.map((e) => e.message).join(', ') ||
        `Request failed (${response.status}). Please try again.`,
    );
    error.status = response.status;
    throw error;
  }
  return data;
}
// Fetch every API page so search, counts, and the customer picker are complete.
async function collection(path, key) {
  const records = [];
  let offset = 0;
  while (true) {
    const page = await api(`${path}?limit=100&offset=${offset}`);
    records.push(...page[key]);
    offset += page[key].length;
    if (!page[key].length || page.total === undefined || offset >= page.total) {
      return records;
    }
  }
}
function invoiceSummary(invoices) {
  const totals = new Map();
  for (const invoice of invoices) {
    const currency = invoice.currency;
    const amounts = totals.get(currency) || { invoiced: 0, outstanding: 0, paid: 0 };
    if (invoice.status !== 'draft') {
      amounts.invoiced += Math.round(invoice.total * 100);
    }
    if (invoice.status === 'issued') {
      amounts.outstanding += Math.round(invoice.outstandingTotal * 100);
    }
    amounts.paid += Math.round(invoice.paidTotal * 100);
    totals.set(currency, amounts);
  }
  return totals;
}
function summaryText(totals, field) {
  if (!totals.size) {
    return money(0);
  }
  return [...totals]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, amounts]) => money(amounts[field] / 100, currency))
    .join(' / ');
}
function toast(message) {
  clearTimeout(toastTimer);
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  toastTimer = setTimeout(() => {
    $('#toast').hidden = true;
  }, 4500);
}
function navigate() {
  state.page = ['#customers', '#settings'].includes(location.hash)
    ? location.hash.slice(1)
    : 'invoices';
  state.query = '';
  $('#search').value = '';
  render();
}
function render() {
  const invoicesPage = state.page === 'invoices';
  const settingsPage = state.page === 'settings';
  const title = settingsPage ? 'Company settings' : invoicesPage ? 'Invoices' : 'Customers';
  document.title = `Ledger — ${title}`;
  $('#breadcrumb').textContent = title;
  $('#page-title').textContent = title;
  $('#page-description').textContent = settingsPage
    ? 'The details behind every invoice. Set up your company here.'
    : invoicesPage
      ? 'Your work, accounted for. Every invoice in one place.'
      : 'Good business starts with good relationships.';
  $('#primary-action').innerHTML =
    `<span class="plus">+</span> ${invoicesPage ? 'New invoice' : 'Add customer'}`;
  $('#primary-action').disabled = !state.loaded;
  $('#primary-action').hidden = settingsPage;
  $('.records').hidden = settingsPage;
  $('#settings-panel').hidden = !settingsPage;
  $('#setup-notice').hidden = !state.loaded || Boolean(state.settings) || settingsPage;
  $('#company-name').textContent = state.settings?.companyName.en || 'Your workspace';
  $('.workspace-icon').textContent = state.settings
    ? initials(state.settings.companyName.en)
    : 'LW';
  $('#summary').hidden = !invoicesPage;
  $('#filters').hidden = !invoicesPage;
  $('#search').placeholder = `Search ${state.page}…`;
  $('#search').setAttribute('aria-label', `Search ${state.page}`);
  $('#currency-label').textContent = invoicesPage
    ? 'Amounts shown in invoice currency'
    : 'English / Bulgarian';
  document.querySelectorAll('nav a').forEach((a) => {
    a.classList.toggle('active', a.dataset.page === state.page);
    if (a.dataset.page === state.page) {
      a.setAttribute('aria-current', 'page');
    } else {
      a.removeAttribute('aria-current');
    }
  });
  document.querySelectorAll('[data-filter]').forEach((b) => {
    b.classList.toggle('active', b.dataset.filter === state.filter);
    b.setAttribute('aria-pressed', String(b.dataset.filter === state.filter));
  });
  $('#nav-count').textContent = state.invoices.length;
  $('#all-count').textContent = state.invoices.length;
  const totals = invoiceSummary(state.invoices);
  $('#total-invoiced').textContent = summaryText(totals, 'invoiced');
  $('#outstanding').textContent = summaryText(totals, 'outstanding');
  $('#paid').textContent = summaryText(totals, 'paid');
  if (!state.loaded) {
    return;
  }
  if (settingsPage) {
    renderSettings();
    return;
  }
  const query = state.query.toLowerCase().trim();
  const rows = invoicesPage
    ? state.invoices.filter(
        (i) =>
          (state.filter === 'all' || i.status === state.filter) &&
          `${i.id} ${customerName(i)} ${i.status} ${i.items.map((item) => `${item.description.en} ${item.description.bg}`).join(' ')}`
            .toLowerCase()
            .includes(query),
      )
    : state.customers.filter((c) =>
        `${c.name.en} ${c.name.bg} ${c.address?.en || ''} ${c.address?.bg || ''} ${c.number || ''}`
          .toLowerCase()
          .includes(query),
      );
  const total = invoicesPage ? state.invoices.length : state.customers.length;
  $('#record-count').textContent =
    `${rows.length} of ${total} ${invoicesPage ? 'invoice' : 'customer'}${total === 1 ? '' : 's'}`;
  $('#table-container').setAttribute('aria-busy', 'false');
  if (!rows.length) {
    $('#table-container').innerHTML =
      `<div class="empty-state"><strong>${query ? 'No matches found' : invoicesPage ? 'A clean slate.' : 'Your next relationship starts here.'}</strong>${query ? 'Try another name or invoice number.' : invoicesPage ? 'Create an invoice to get things moving.' : 'Add your first customer to get started.'}${!query ? `<br><button class="button" data-create>${invoicesPage ? 'New invoice' : 'Add customer'}</button>` : ''}</div>`;
    return;
  }
  $('#table-container').innerHTML = invoicesPage
    ? `<table><thead><tr><th scope="col">Invoice</th><th scope="col">Customer</th><th scope="col">Status</th><th scope="col">Items</th><th scope="col" class="amount">Amount</th></tr></thead><tbody>${rows.map((i) => `<tr><td><button class="text-button" data-invoice="${escapeHtml(i.id)}">${escapeHtml(i.id)}</button><small>${escapeHtml(i.invoiceNumber || 'Draft invoice')}</small></td><td><span class="avatar" aria-hidden="true">${escapeHtml(initials(customerName(i)))}</span>${escapeHtml(customerName(i))}</td><td><span class="status ${escapeHtml(i.status)}">${escapeHtml(i.status)}</span></td><td>${i.items.length} ${i.items.length === 1 ? 'item' : 'items'}</td><td class="amount"><strong>${money(i.total, i.currency)}</strong></td></tr>`).join('')}</tbody></table>`
    : `<table><thead><tr><th scope="col">Customer</th><th scope="col">Address</th><th scope="col">Contact number</th></tr></thead><tbody>${rows.map((c) => `<tr><td><strong>${escapeHtml(c.name.en)}</strong><small lang="bg">${escapeHtml(c.name.bg)}</small></td><td>${escapeHtml(c.address?.en || '—')}<small lang="bg">${escapeHtml(c.address?.bg)}</small></td><td>${escapeHtml(c.number || '—')}</td></tr>`).join('')}</tbody></table>`;
}
function field(label, name, options = {}) {
  const { type = 'text', value = '', required = true, extra = '', placeholder = '' } = options;
  return `<label class="field">${label}<input name="${name}" type="${type}" value="${escapeHtml(value)}" ${required ? 'required' : ''} ${extra} placeholder="${escapeHtml(placeholder)}"></label>`;
}
function itemMarkup(item = {}, index = 1) {
  return `<div class="line-item"><div class="line-heading"><span>LINE ITEM ${index}</span><button type="button" data-remove-item aria-label="Remove line item ${index}">Remove</button></div><div class="field-grid">${field('Description · English', 'description-en', { value: item.description?.en, placeholder: 'e.g. Design services' })}${field('Description · Bulgarian', 'description-bg', { value: item.description?.bg, placeholder: 'напр. Дизайн услуги', extra: 'lang="bg"' })}${field('Quantity', 'quantity', { type: 'number', value: item.quantity ?? 1, extra: 'min="0.000001" step="0.000001"' })}${field(`Unit price · ${escapeHtml(state.currency)}`, 'unitPrice', { type: 'number', value: item.unitPrice ?? '', extra: 'min="0" step="0.01"', placeholder: '0.00' })}</div></div>`;
}
function readInvoice() {
  return {
    customerId: $('#editor-form').elements.customerId.value,
    items: [...document.querySelectorAll('.line-item')].map((row) => ({
      description: {
        en: row.querySelector('[name="description-en"]').value.trim(),
        bg: row.querySelector('[name="description-bg"]').value.trim(),
      },
      quantity: Number(row.querySelector('[name="quantity"]').value),
      unitPrice: Number(row.querySelector('[name="unitPrice"]').value),
    })),
  };
}
function totalFor(items) {
  return (
    items.reduce((sum, item) => {
      if (
        !Number.isFinite(item.quantity) ||
        !Number.isFinite(item.unitPrice) ||
        item.quantity < 0 ||
        item.unitPrice < 0
      ) {
        return sum;
      }
      const quantity = BigInt(Math.round(item.quantity * 1_000_000));
      const price = BigInt(Math.round(item.unitPrice * 100));
      return sum + Number((quantity * price + 500_000n) / 1_000_000n);
    }, 0) / 100
  );
}
function updateTotal() {
  $('#form-total').textContent = money(totalFor(readInvoice().items));
  const rows = [...document.querySelectorAll('.line-item')];
  rows.forEach((row, i) => {
    row.querySelector('.line-heading span').textContent = `LINE ITEM ${i + 1}`;
    row.querySelector('[data-remove-item]').disabled = rows.length === 1;
  });
}
function showEditor(type, draft = null) {
  if (type === 'invoice' && !state.settings) {
    location.hash = '#settings';
    toast('Set up your company before creating an invoice.');
    return;
  }
  mode = type;
  $('#form-error').hidden = true;
  $('#save-button').hidden = false;
  $('#save-button').disabled = false;
  $('#dialog-title').textContent = type === 'invoice' ? 'New invoice' : 'Add customer';
  $('#dialog-eyebrow').textContent =
    type === 'invoice' ? 'MAKE YOUR WORK COUNT' : 'GROW YOUR ADDRESS BOOK';
  $('#save-button').textContent = type === 'invoice' ? 'Create invoice' : 'Add customer';
  if (type === 'customer') {
    $('#form-content').innerHTML =
      `<p class="form-note">Add both name translations so your invoices are ready in either language. Addresses are optional.</p><div class="field-grid">${field('Name · English', 'name-en', { placeholder: 'Company or full name' })}${field('Name · Bulgarian', 'name-bg', { placeholder: 'Име на фирма или лице', extra: 'lang="bg"' })}${field('Address · English <small>· optional</small>', 'address-en', { required: false, placeholder: 'Street, city, postal code' })}${field('Address · Bulgarian <small>· optional</small>', 'address-bg', { required: false, placeholder: 'Улица, град, пощенски код', extra: 'lang="bg"' })}</div>${field('Contact number <small>· optional</small>', 'number', { type: 'tel', required: false, placeholder: '+359 …' })}`;
  } else {
    $('#form-content').innerHTML =
      `<label class="field">Customer<select name="customerId" required><option value="">Choose a customer</option>${state.customers.map((c) => `<option value="${escapeHtml(c.id)}" ${draft?.customerId === c.id ? 'selected' : ''}>${escapeHtml(c.name.en)}</option>`).join('')}</select></label><button class="text-button" type="button" id="inline-customer">+ Add a new customer</button><h3 class="section-title">Invoice items</h3><p class="form-note">Include an English and Bulgarian description for each item.</p><div id="line-items">${(draft?.items || [{}]).map((item, i) => itemMarkup(item, i + 1)).join('')}</div><button type="button" class="button" id="add-item">+ Add line item</button><div class="invoice-total"><span>Total <small>(${escapeHtml(state.currency)})</small></span><strong id="form-total">${money(0)}</strong></div><p class="form-note">Your invoice will be created as a draft.</p>`;
    updateTotal();
  }
  if (!$('#editor').open) {
    $('#editor').showModal();
  } else {
    $('#form-content').querySelector('input, select')?.focus();
  }
}
function closeEditor() {
  $('#editor').close();
  invoiceDraft = null;
  returnToInvoice = false;
}
function showInvoice(id) {
  const invoice = state.invoices.find((i) => i.id === id);
  if (!invoice) {
    return;
  }
  mode = 'detail';
  $('#dialog-title').textContent = invoice.id;
  $('#dialog-eyebrow').textContent = 'INVOICE DETAILS';
  $('#save-button').hidden = true;
  $('#form-error').hidden = true;
  const customer = invoice.customer || customerFor(invoice);
  $('#form-content').innerHTML =
    `<div class="detail-meta"><span>${escapeHtml(invoice.invoiceNumber || 'Draft invoice')}</span><span class="status ${escapeHtml(invoice.status)}">${escapeHtml(invoice.status)}</span></div><div class="detail-customer"><small>BILL TO</small><strong>${escapeHtml(customerName(invoice))}</strong><br>${escapeHtml(customer?.address?.en || '')}</div><div class="table-container" style="min-height:0"><table><thead><tr><th>Description</th><th>Qty</th><th class="amount">Unit price</th><th class="amount">Amount</th></tr></thead><tbody>${invoice.items.map((item) => `<tr><td>${escapeHtml(item.description.en)}<small lang="bg">${escapeHtml(item.description.bg)}</small></td><td>${item.quantity}</td><td class="amount">${money(item.unitPrice, invoice.currency)}</td><td class="amount">${money(item.total, invoice.currency)}</td></tr>`).join('')}</tbody></table></div><div class="invoice-total"><span>Total</span><strong>${money(invoice.total, invoice.currency)}</strong></div>`;
  $('#editor').showModal();
}
$('#primary-action').addEventListener('click', () =>
  showEditor(state.page === 'invoices' ? 'invoice' : 'customer'),
);
$('#search').addEventListener('input', (event) => {
  state.query = event.target.value;
  render();
});
$('#filters').addEventListener('click', (event) => {
  const button = event.target.closest('[data-filter]');
  if (button) {
    state.filter = button.dataset.filter;
    render();
  }
});
$('#table-container').addEventListener('click', (event) => {
  const invoice = event.target.closest('[data-invoice]');
  if (invoice) {
    showInvoice(invoice.dataset.invoice);
  }
  if (event.target.closest('[data-create]')) {
    showEditor(state.page === 'invoices' ? 'invoice' : 'customer');
  }
});
$('#editor').addEventListener('cancel', (event) => {
  if ($('#save-button').disabled) {
    event.preventDefault();
  } else {
    invoiceDraft = null;
    returnToInvoice = false;
  }
});
$('#editor-form').addEventListener('click', (event) => {
  if (event.target.closest('[data-close]')) {
    if ($('#save-button').disabled) {
      return;
    }
    if (returnToInvoice) {
      returnToInvoice = false;
      showEditor('invoice', invoiceDraft);
      invoiceDraft = null;
    } else {
      closeEditor();
    }
  }
  if (event.target.closest('#add-item')) {
    $('#line-items').insertAdjacentHTML(
      'beforeend',
      itemMarkup({}, document.querySelectorAll('.line-item').length + 1),
    );
    updateTotal();
    $('#line-items').lastElementChild.querySelector('input').focus();
  }
  if (
    event.target.closest('[data-remove-item]') &&
    document.querySelectorAll('.line-item').length > 1
  ) {
    event.target.closest('.line-item').remove();
    updateTotal();
  }
  if (event.target.closest('#inline-customer')) {
    invoiceDraft = readInvoice();
    returnToInvoice = true;
    showEditor('customer');
  }
});
$('#editor-form').addEventListener('input', () => {
  if (mode === 'invoice') {
    updateTotal();
  }
});
$('#editor-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (mode === 'detail' || $('#save-button').disabled) {
    return;
  }
  const button = $('#save-button');
  const label = button.textContent;
  const submittedMode = mode;
  const fields = new FormData(event.target);
  $('#form-error').hidden = true;
  button.disabled = true;
  button.textContent = 'Creating…';
  try {
    if (mode === 'customer') {
      const body = {
        name: { en: fields.get('name-en').trim(), bg: fields.get('name-bg').trim() },
        address: {
          en: fields.get('address-en').trim() || null,
          bg: fields.get('address-bg').trim() || null,
        },
        number: fields.get('number').trim(),
      };
      if (Object.values(body.name).some((v) => !v)) {
        throw new Error('Please complete both name translations.');
      }
      const result = await api('customers', body);
      const customer = result.customer;
      state.customers.push(customer);
      if (returnToInvoice) {
        returnToInvoice = false;
        showEditor('invoice', { ...invoiceDraft, customerId: customer.id });
        invoiceDraft = null;
      } else {
        closeEditor();
      }
      toast('Customer added.');
    } else {
      const body = readInvoice();
      if (
        !body.customerId ||
        body.items.some(
          (i) =>
            !i.description.en ||
            !i.description.bg ||
            !Number.isFinite(i.quantity) ||
            i.quantity <= 0 ||
            !Number.isFinite(i.unitPrice) ||
            i.unitPrice < 0,
        )
      ) {
        throw new Error(
          'Complete every item with both descriptions, a positive quantity, and a valid price.',
        );
      }
      const total = totalFor(body.items);
      if (!Number.isFinite(total) || total > 10_000_000_000) {
        throw new Error('The invoice total is too large.');
      }
      const result = await api('invoices', body);
      const invoice = result.invoice;
      state.invoices.unshift(invoice);
      state.filter = 'all';
      state.query = '';
      $('#search').value = '';
      closeEditor();
      toast('Draft invoice created.');
    }
    render();
  } catch (error) {
    $('#form-error').textContent = error.message;
    $('#form-error').hidden = false;
  } finally {
    button.disabled = false;
    if (mode === submittedMode) {
      button.textContent = label;
    }
  }
});
function renderSettings() {
  const settings = state.settings;
  $('#settings-form-content').innerHTML =
    `<div class="field-grid">${field('Company name · English', 'company-name-en', { value: settings?.companyName.en, extra: 'maxlength="2000"' })}${field('Company name · Bulgarian', 'company-name-bg', { value: settings?.companyName.bg, extra: 'lang="bg" maxlength="2000"' })}${field('Company address · English <small>· optional</small>', 'company-address-en', { value: settings?.companyAddress?.en, required: false, extra: 'maxlength="2000"' })}${field('Company address · Bulgarian <small>· optional</small>', 'company-address-bg', { value: settings?.companyAddress?.bg, required: false, extra: 'lang="bg" maxlength="2000"' })}${field('Company / registration number <small>· optional</small>', 'company-number', { value: settings?.companyNumber, required: false, extra: 'maxlength="200"' })}${field('Currency', 'currency', { value: settings?.currency || 'EUR', extra: 'pattern="[A-Za-z]{3}" maxlength="3" list="currencies"', placeholder: 'EUR' })}</div><datalist id="currencies"><option value="EUR"><option value="BGN"><option value="USD"><option value="GBP"></datalist><p class="form-note">Use a three-letter currency code. New invoices use this currency; existing invoices keep their original currency.</p>`;
  $('#settings-error').hidden = true;
  $('#settings-save').disabled = false;
  $('#settings-save').textContent = settings ? 'Save changes' : 'Save company settings';
}
$('#settings-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('#settings-save');
  if (button.disabled || !state.loaded) {
    return;
  }
  const fields = new FormData(event.target);
  const body = {
    companyName: {
      en: fields.get('company-name-en').trim(),
      bg: fields.get('company-name-bg').trim(),
    },
    companyAddress: {
      en: fields.get('company-address-en').trim() || null,
      bg: fields.get('company-address-bg').trim() || null,
    },
    companyNumber: fields.get('company-number').trim() || null,
    currency: fields.get('currency').trim().toUpperCase(),
  };
  const label = button.textContent;
  $('#settings-error').hidden = true;
  button.disabled = true;
  button.textContent = 'Saving…';
  try {
    if (!body.companyName.en || !body.companyName.bg) {
      throw new Error('Please enter the company name in both languages.');
    }
    if (!/^[A-Z]{3}$/.test(body.currency)) {
      throw new Error('Use a three-letter currency code, such as EUR.');
    }
    const result = await api('settings', body, 'PUT');
    state.settings = result.settings;
    state.currency = result.settings.currency;
    render();
    toast('Company settings saved. You can now create invoices.');
  } catch (error) {
    $('#settings-error').textContent = error.message;
    $('#settings-error').hidden = false;
  } finally {
    button.disabled = false;
    button.textContent = state.settings ? 'Save changes' : label;
  }
});
window.addEventListener('hashchange', navigate);
async function load() {
  navigate();
  try {
    const [invoices, customers, settings] = await Promise.all([
      collection('invoices', 'invoices'),
      collection('customers', 'customers'),
      api('settings').catch((error) => {
        if (error.status === 404) {
          return { settings: null };
        }
        throw error;
      }),
    ]);
    state.invoices = invoices;
    state.customers = customers;
    state.settings = settings.settings;
    state.currency = state.settings?.currency || 'EUR';
    state.loaded = true;
    $('#load-error').hidden = true;
    render();
  } catch {
    $('#load-error').textContent =
      'Your workspace could not be loaded. Check the API connection and try again.';
    $('#load-error').hidden = false;
    $('#table-container').setAttribute('aria-busy', 'false');
    $('#table-container').innerHTML =
      '<div class="empty-state"><strong>Unable to load records</strong><button class="button" id="retry">Try again</button></div>';
    $('#record-count').textContent = 'Records unavailable';
    $('#retry').addEventListener('click', load);
  }
}
load();
