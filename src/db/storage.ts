import { z } from 'zod';
import { HTTPException } from 'hono/http-exception';
import {
  MAX_MINOR,
  type PaymentMethods,
  PaymentMethod,
  type CustomerInput,
  type CustomerPatch,
  type InvoiceItemInput,
  type InvoiceInput,
  type InvoicePatch,
  type InvoiceProductInput,
  type ProductInput,
  type PaymentInput,
  MAX_INVOICE_NUMBER,
  type SettingsInput,
} from '../types';
import type {
  CustomerRow,
  SettingsRow,
  InvoiceRow,
  InvoiceItemRow,
  PaymentMethodRow,
  PaymentRow,
  ProductRow,
} from './models';
import { catalogPrices, productResult } from './products';
import { fail } from './errors';

type InvoiceWithPaid = InvoiceRow & { paid_minor: number };
type CatalogInput = z.infer<typeof ProductInput>;
type SnapshotItem = z.infer<typeof InvoiceItemInput> & {
  newProduct?: CatalogInput;
  productId: string | null;
  currency: string;
};
const minor = (value: number) => Math.round(value * 100);
const major = (value: number) => value / 100;
const customerResult = (r: CustomerRow) => ({
  id: r.id,
  name: { bg: r.name_bg, en: r.name_en },
  address: { bg: r.address_bg, en: r.address_en },
  number: r.number,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
const settingsQuery =
  'SELECT settings.*, next_number FROM settings JOIN invoice_sequence USING (id) WHERE id = 1';
type SettingsWithSequence = SettingsRow & { next_number: number };
const paymentMethodsQuery = 'SELECT * FROM payment_methods WHERE settings_id = 1 ORDER BY position';
const settingsResult = (r: SettingsWithSequence, methods: PaymentMethodRow[]) => ({
  paymentMethods: {
    defaultId: methods.find((method) => method.is_default)?.id ?? 'cash',
    bankTransfers: methods.map(({ id, bank, bank_bg, nickname, iban, bic }) => ({
      id,
      bank,
      iban,
      bic,
      ...(nickname && { nickname }),
      ...(bank_bg && { bankBg: bank_bg }),
    })),
  },
  nextInvoiceNumber: r.next_number,
  companyName: { bg: r.company_name_bg, en: r.company_name_en },
  companyAddress: { bg: r.company_address_bg, en: r.company_address_en },
  companyNumber: r.company_number,
  currency: r.currency,
});
const paymentResult = (r: PaymentRow) => ({
  id: r.id,
  invoiceId: r.invoice_id,
  amount: major(r.amount_minor),
  paidAt: r.paid_at,
  reference: r.reference,
  createdAt: r.created_at,
});
function invoiceResult(r: InvoiceWithPaid, items: InvoiceItemRow[]) {
  return {
    id: r.id,
    customerId: r.customer_id,
    status: r.status,
    paymentMethod:
      r.payment_method_id === null
        ? null
        : r.payment_method_id === 'cash'
          ? { type: 'cash' as const }
          : PaymentMethod.parse({
              type: 'bankTransfer',
              id: r.payment_method_id,
              bank: r.payment_bank,
              ...(r.payment_bank_bg && { bankBg: r.payment_bank_bg }),
              iban: r.payment_iban,
              bic: r.payment_bic,
            }),
    invoiceNumber: r.invoice_number,
    currency: r.currency,
    issueDate: r.issue_date,
    dueDate: r.due_date,
    notes: r.notes,
    subtotal: major(r.subtotal_minor),
    tax: major(r.tax_minor),
    total: major(r.total_minor),
    paidTotal: major(r.paid_minor),
    outstandingTotal: major(r.total_minor - r.paid_minor),
    revision: r.revision,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    customer:
      r.customer_name_en === null
        ? null
        : {
            name: { bg: r.customer_name_bg, en: r.customer_name_en! },
            address: { bg: r.customer_address_bg, en: r.customer_address_en },
            number: r.customer_number,
          },
    company:
      r.company_name_en === null
        ? null
        : {
            name: { bg: r.company_name_bg, en: r.company_name_en! },
            address: { bg: r.company_address_bg, en: r.company_address_en },
            number: r.company_number,
          },
    items: items.map((item) => ({
      id: item.id,
      position: item.position,
      description: { bg: item.description_bg, en: item.description_en },
      productId: item.product_id,
      currency: item.currency,
      quantity: item.quantity,
      unitPrice: major(item.unit_price_minor),
      taxRate: item.tax_rate,
      subtotal: major(item.subtotal_minor),
      tax: major(item.tax_minor),
      total: major(item.total_minor),
    })),
    products: items.map((item) => ({
      id: item.id,
      productId: item.product_id,
      position: item.position,
      name: { bg: item.description_bg, en: item.description_en },
      price: major(item.unit_price_minor),
      currency: item.currency,
      quantity: item.quantity,
      taxRate: item.tax_rate,
      subtotal: major(item.subtotal_minor),
      tax: major(item.tax_minor),
      total: major(item.total_minor),
    })),
  };
}
const invoiceSelect = `SELECT i.*, COALESCE((SELECT SUM(amount_minor) FROM payments p WHERE p.invoice_id = i.id), 0) AS paid_minor FROM invoices i`;

export async function listCustomers(db: D1Database, limit: number, offset: number) {
  const [rows, count] = await db.batch<Record<string, unknown>>([
    db
      .prepare('SELECT * FROM customers ORDER BY created_at DESC, id LIMIT ? OFFSET ?')
      .bind(limit, offset),
    db.prepare('SELECT COUNT(*) AS total FROM customers'),
  ]);
  return {
    customers: (rows!.results as unknown as CustomerRow[]).map(customerResult),
    total: Number(count!.results[0]!.total),
    limit,
    offset,
  };
}
export async function createCustomer(db: D1Database, input: z.infer<typeof CustomerInput>) {
  const row = await db
    .prepare(
      `INSERT INTO customers (id, name_bg, name_en, address_bg, address_en, number)
    VALUES (?, ?, ?, ?, ?, ?) RETURNING *`,
    )
    .bind(
      crypto.randomUUID(),
      input.name.bg ?? null,
      input.name.en,
      input.address?.bg ?? null,
      input.address?.en ?? null,
      input.number ?? null,
    )
    .first<CustomerRow>();
  return customerResult(row!);
}
export async function editCustomer(
  db: D1Database,
  id: string,
  input: z.infer<typeof CustomerPatch>,
) {
  const values: (string | null)[] = [];
  const fields: string[] = [];
  const set = (column: string, value: string | null | undefined) => {
    if (value !== undefined) {
      fields.push(`${column} = ?`);
      values.push(value);
    }
  };
  set('name_bg', input.name?.bg);
  set('name_en', input.name?.en);
  set('address_bg', input.address?.bg);
  set('address_en', input.address?.en);
  set('number', input.number);
  const row = await db
    .prepare(
      `UPDATE customers SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ? RETURNING *`,
    )
    .bind(...values, id)
    .first<CustomerRow>();
  if (!row) {
    fail(404, 'Customer not found');
  }
  return customerResult(row);
}
async function readSettings(db: D1Database, writes: D1PreparedStatement[] = []) {
  const results = await db.batch<SettingsWithSequence | PaymentMethodRow>([
    ...writes,
    db.prepare(settingsQuery),
    db.prepare(paymentMethodsQuery),
  ]);
  if (writes.length && !results[0]!.meta.changes) {
    fail(409, 'Choose a number higher than every existing invoice number.');
  }
  const row = results[writes.length]!.results[0] as SettingsWithSequence | undefined;
  if (!row) {
    fail(404, 'Company settings have not been configured');
  }
  return settingsResult(row, results[writes.length + 1]!.results as PaymentMethodRow[]);
}
export async function getSettings(db: D1Database) {
  return readSettings(db);
}
export async function updateSettings(db: D1Database, input: z.infer<typeof SettingsInput>) {
  // A rejected counter change must also leave every payment method untouched.
  const validNumber =
    '(? IS NULL OR ? > (SELECT COALESCE(MAX(CAST(invoice_number AS INTEGER)), 0) FROM invoices))';
  const next = input.nextInvoiceNumber ?? null;
  const upsert = db
    .prepare(
      `INSERT INTO settings
    (id, company_name_bg, company_name_en, company_address_bg, company_address_en, company_number, currency)
    SELECT 1, ?, ?, ?, ?, ?, ?
    WHERE ${validNumber}
    ON CONFLICT(id) DO UPDATE SET
    company_name_bg = excluded.company_name_bg, company_name_en = excluded.company_name_en,
    company_address_bg = excluded.company_address_bg, company_address_en = excluded.company_address_en,
    company_number = excluded.company_number, currency = excluded.currency,
    updated_at = CURRENT_TIMESTAMP`,
    )
    .bind(
      input.companyName.bg ?? null,
      input.companyName.en,
      input.companyAddress?.bg ?? null,
      input.companyAddress?.en ?? null,
      input.companyNumber ?? null,
      input.currency,
      next,
      next,
    );
  const writes = [upsert];
  if (input.nextInvoiceNumber !== undefined) {
    writes.push(
      db
        .prepare('UPDATE invoice_sequence SET next_number = ? WHERE id = 1 AND changes() = 1')
        .bind(input.nextInvoiceNumber),
    );
  }
  if (input.paymentMethods) {
    const { defaultId, bankTransfers } = input.paymentMethods;
    writes.push(
      db
        .prepare(`DELETE FROM payment_methods WHERE settings_id = 1 AND ${validNumber}`)
        .bind(next, next),
    );
    const insert =
      db.prepare(`INSERT INTO payment_methods (id, position, bank, iban, bic, nickname, bank_bg, is_default)
      SELECT ?, ?, ?, ?, ?, ?, ?, ? WHERE ${validNumber}`);
    for (const [position, method] of bankTransfers.entries()) {
      writes.push(
        insert.bind(
          method.id,
          position,
          method.bank,
          method.iban,
          method.bic,
          method.nickname || null,
          method.bankBg || null,
          Number(method.id === defaultId),
          next,
          next,
        ),
      );
    }
  }
  return readSettings(db, writes);
}
export async function deleteInvoice(db: D1Database, id: string) {
  const [deleted, remaining] = await db.batch([
    db
      .prepare(
        `DELETE FROM invoices WHERE id = ?
      AND NOT EXISTS (SELECT 1 FROM payments WHERE invoice_id = ?)`,
      )
      .bind(id, id),
    db.prepare('SELECT id FROM invoices WHERE id = ?').bind(id),
  ]);
  if (!deleted!.meta.changes) {
    if (remaining!.results.length) {
      fail(409, 'Invoices with recorded payments cannot be deleted.');
    }
    fail(404, 'Invoice not found');
  }
}

export async function getInvoice(db: D1Database, id: string) {
  const [invoices, items] = await db.batch<Record<string, unknown>>([
    db.prepare(`${invoiceSelect} WHERE i.id = ?`).bind(id),
    db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ? ORDER BY position').bind(id),
  ]);
  const invoice = invoices!.results[0] as unknown as InvoiceWithPaid | undefined;
  if (!invoice) {
    fail(404, 'Invoice not found');
  }
  return invoiceResult(invoice, items!.results as unknown as InvoiceItemRow[]);
}
export async function listInvoices(db: D1Database, limit: number, offset: number) {
  const [invoices, items, count] = await db.batch<Record<string, unknown>>([
    db
      .prepare(`${invoiceSelect} ORDER BY i.created_at DESC, i.id LIMIT ? OFFSET ?`)
      .bind(limit, offset),
    db
      .prepare(
        `SELECT * FROM invoice_items WHERE invoice_id IN
      (SELECT id FROM invoices ORDER BY created_at DESC, id LIMIT ? OFFSET ?) ORDER BY invoice_id, position`,
      )
      .bind(limit, offset),
    db.prepare('SELECT COUNT(*) AS total FROM invoices'),
  ]);
  const grouped = new Map<string, InvoiceItemRow[]>();
  for (const item of items!.results as unknown as InvoiceItemRow[]) {
    if (!grouped.has(item.invoice_id)) {
      grouped.set(item.invoice_id, []);
    }
    grouped.get(item.invoice_id)!.push(item);
  }
  return {
    invoices: (invoices!.results as unknown as InvoiceWithPaid[]).map((r) =>
      invoiceResult(r, grouped.get(r.id) ?? []),
    ),
    total: Number(count!.results[0]!.total),
    limit,
    offset,
  };
}
async function resolveProducts(
  db: D1Database,
  selections: z.infer<typeof InvoiceProductInput>[],
  defaultCurrency: string,
  requestedCurrency?: string,
): Promise<SnapshotItem[]> {
  // One query gives all selected products a consistent catalog snapshot, even if
  // catalog entries are edited concurrently. Stored invoice rows never join back.
  const { results } = await db
    .prepare('SELECT * FROM products WHERE id IN (SELECT value FROM json_each(?))')
    .bind(JSON.stringify(selections.flatMap((s) => ('productId' in s ? [s.productId] : []))))
    .all<ProductRow>();
  const products = new Map(results.map((row) => [row.id, productResult(row)]));
  const sources = selections.map((line) => {
    if ('productId' in line) {
      const product = products.get(line.productId);
      if (!product) {
        fail(404, `Product not found: ${line.productId}`);
      }
      return product;
    }
    if ('newProduct' in line) {
      return { name: line.newProduct.name, prices: catalogPrices(line.newProduct) };
    }
    return null;
  });
  const catalog = sources.filter((source) => source !== null);
  const common = catalog[0]?.prices.filter(({ currency }) =>
    catalog.every(({ prices }) => prices.some((p) => p.currency === currency)),
  );
  const currency =
    requestedCurrency ??
    (common?.some((p) => p.currency === defaultCurrency)
      ? defaultCurrency
      : common?.[0]?.currency) ??
    defaultCurrency;
  if (common && !common.some((p) => p.currency === currency)) {
    fail(400, 'All invoice products must have a price in the invoice currency');
  }
  return selections.map((selection, index) => {
    const source = sources[index];
    const bg = selection.name?.bg === undefined ? source?.name.bg : selection.name.bg;
    return {
      productId:
        'productId' in selection
          ? selection.productId
          : 'newProduct' in selection
            ? crypto.randomUUID()
            : null,
      newProduct: 'newProduct' in selection ? selection.newProduct : undefined,
      description: { bg: bg ?? null, en: selection.name?.en ?? source!.name.en },
      unitPrice: selection.price ?? source!.prices.find((p) => p.currency === currency)!.price,
      currency,
      quantity: selection.quantity,
      taxRate: selection.taxRate,
    };
  });
}
function calculate(items: SnapshotItem[], expectedTotal?: number) {
  const lines = items.map((item) => {
    const unitPrice = minor(item.unitPrice);
    const quantity = BigInt(Math.round(item.quantity * 1_000_000));
    const subtotal = Number((quantity * BigInt(unitPrice) + 500_000n) / 1_000_000n);
    const tax = Number(
      (BigInt(subtotal) * BigInt(Math.round(item.taxRate * 100)) + 5000n) / 10000n,
    );
    if (!Number.isSafeInteger(subtotal + tax) || subtotal + tax > MAX_MINOR) {
      fail(400, 'Line amount is too large');
    }
    return { ...item, id: crypto.randomUUID(), unitPrice, subtotal, tax, total: subtotal + tax };
  });
  const subtotal = lines.reduce((sum, line) => sum + line.subtotal, 0);
  const tax = lines.reduce((sum, line) => sum + line.tax, 0);
  const total = subtotal + tax;
  if (!Number.isSafeInteger(total) || total > MAX_MINOR) {
    fail(400, 'Invoice total is too large');
  }
  if (expectedTotal !== undefined && minor(expectedTotal) !== total) {
    fail(400, 'Total does not match the calculated line amounts');
  }
  return { lines, subtotal, tax, total };
}
function itemStatements(
  db: D1Database,
  id: string,
  token: string,
  lines: ReturnType<typeof calculate>['lines'],
) {
  return lines.flatMap((line, position) => {
    const item = db
      .prepare(
        `INSERT INTO invoice_items
    (id, invoice_id, position, description_bg, description_en, quantity, unit_price_minor, tax_rate, subtotal_minor, tax_minor, total_minor, product_id, currency)
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE EXISTS
    (SELECT 1 FROM invoices WHERE id = ? AND mutation_token = ? AND status = 'draft')`,
      )
      .bind(
        line.id,
        id,
        position,
        line.description.bg ?? null,
        line.description.en,
        line.quantity,
        line.unitPrice,
        line.taxRate,
        line.subtotal,
        line.tax,
        line.total,
        line.productId,
        line.currency,
        id,
        token,
      );
    const product = line.newProduct;
    if (!product) {
      return [item];
    }
    const [primary, alternate] = catalogPrices(product);
    const insertProduct = db
      .prepare(
        `INSERT INTO products (id, name_bg, name_en, price_minor, currency, alternate_price_minor)
      SELECT ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM invoices WHERE id = ? AND mutation_token = ? AND status = 'draft')`,
      )
      .bind(
        line.productId,
        product.name.bg ?? null,
        product.name.en,
        minor(primary!.price),
        primary!.currency,
        alternate ? minor(alternate.price) : null,
        id,
        token,
      );
    return [insertProduct, item];
  });
}
function resolvePaymentMethod(
  methods: z.infer<typeof PaymentMethods>,
  id = methods.defaultId,
): z.infer<typeof PaymentMethod> {
  if (id === 'cash') {
    return { type: 'cash' };
  }
  const transfer = methods.bankTransfers.find((option) => option.id === id);
  if (!transfer) {
    fail(400, 'Choose an available payment method.');
  }
  return PaymentMethod.parse({ type: 'bankTransfer', ...transfer });
}

function paymentColumns(method: z.infer<typeof PaymentMethod> | null) {
  if (method?.type === 'bankTransfer') {
    return [method.id, method.bank, method.iban, method.bic, method.bankBg ?? null];
  }
  return [method?.type ?? null, null, null, null, null];
}

export async function createInvoice(db: D1Database, input: z.infer<typeof InvoiceInput>) {
  const settings = await getSettings(db).catch((error) => {
    if (error instanceof HTTPException && error.status === 404) {
      fail(409, 'Configure company settings before creating invoices');
    }
    throw error;
  });
  const items = input.products
    ? await resolveProducts(db, input.products, settings.currency, input.currency)
    : input.items!.map((item) => ({
        ...item,
        productId: null,
        currency: input.currency ?? settings.currency,
      }));
  const amounts = calculate(items, input.total);
  if (!(await db.prepare('SELECT id FROM customers WHERE id = ?').bind(input.customerId).first())) {
    fail(404, 'Customer not found');
  }
  const id = crypto.randomUUID();
  const token = crypto.randomUUID();
  const [insert] = await db.batch([
    db
      .prepare(
        `INSERT INTO invoices (id, customer_id, currency, issue_date, due_date, notes, subtotal_minor, tax_minor, total_minor, mutation_token, payment_method_id, payment_bank, payment_iban, payment_bic, payment_bank_bg, invoice_number)
      SELECT ?, ?, ?, COALESCE(?, date('now')), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, printf('%010d', next_number) FROM invoice_sequence
      WHERE id = 1 AND next_number <= ${MAX_INVOICE_NUMBER}`,
      )
      .bind(
        id,
        input.customerId,
        items[0]!.currency,
        input.issueDate ?? null,
        input.dueDate ?? null,
        input.notes ?? null,
        amounts.subtotal,
        amounts.tax,
        amounts.total,
        token,
        ...paymentColumns(resolvePaymentMethod(settings.paymentMethods, input.paymentMethodId)),
      ),
    db.prepare(
      'UPDATE invoice_sequence SET next_number = next_number + 1 WHERE id = 1 AND changes() = 1',
    ),
    ...itemStatements(db, id, token, amounts.lines),
  ]);
  if (!insert!.meta.changes) {
    fail(409, 'The ten-digit invoice number sequence is exhausted.');
  }
  return getInvoice(db, id);
}
export async function editInvoice(db: D1Database, id: string, input: z.infer<typeof InvoicePatch>) {
  const current = await getInvoice(db, id);
  if (current.status !== 'draft') {
    fail(409, 'Only draft invoices can be edited');
  }
  if (
    input.customerId &&
    !(await db.prepare('SELECT id FROM customers WHERE id = ?').bind(input.customerId).first())
  ) {
    fail(404, 'Customer not found');
  }
  const items = input.products
    ? await resolveProducts(db, input.products, current.currency, input.currency)
    : input.items
      ? input.items.map((item) => ({
          ...item,
          productId: null,
          currency: input.currency ?? current.currency,
        }))
      : current.items;
  const amounts = calculate(items, input.total);
  const token = crypto.randomUUID();
  const paymentMethod =
    input.paymentMethodId === undefined
      ? current.paymentMethod
      : resolvePaymentMethod((await getSettings(db)).paymentMethods, input.paymentMethodId);
  const statements = [
    db
      .prepare(
        `UPDATE invoices SET payment_method_id = ?, payment_bank = ?, payment_iban = ?, payment_bic = ?, payment_bank_bg = ?, customer_id = ?, issue_date = ?, due_date = ?, notes = ?, currency = ?,
    subtotal_minor = ?, tax_minor = ?, total_minor = ?, mutation_token = ?, revision = revision + 1, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND status = 'draft' AND revision = ?`,
      )
      .bind(
        ...paymentColumns(paymentMethod),
        input.customerId ?? current.customerId,
        input.issueDate ?? current.issueDate,
        input.dueDate === undefined ? current.dueDate : input.dueDate,
        input.notes === undefined ? current.notes : input.notes,
        items[0]!.currency,
        amounts.subtotal,
        amounts.tax,
        amounts.total,
        token,
        id,
        current.revision,
      ),
  ];
  if (input.items || input.products) {
    statements.push(
      db
        .prepare(
          `DELETE FROM invoice_items WHERE invoice_id = ? AND EXISTS
      (SELECT 1 FROM invoices WHERE id = ? AND mutation_token = ? AND status = 'draft')`,
        )
        .bind(id, id, token),
    );
    statements.push(...itemStatements(db, id, token, amounts.lines));
  }
  const result = await db.batch<Record<string, unknown>>(statements);
  if (!result[0]!.meta.changes) {
    fail(409, 'Invoice changed during this request; reload and retry');
  }
  return getInvoice(db, id);
}
export async function issueInvoice(db: D1Database, id: string) {
  // Drafts created before numbering moved to creation still need a number at issue.
  const eligible = `next_number <= ${MAX_INVOICE_NUMBER} AND EXISTS (SELECT 1 FROM invoices WHERE id = ? AND status = 'draft' AND invoice_number IS NULL)
    AND EXISTS (SELECT 1 FROM settings WHERE id = 1)
    AND EXISTS (SELECT 1 FROM invoice_items WHERE invoice_id = ?)`;
  const result = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `UPDATE invoice_sequence SET next_number = next_number + 1 WHERE id = 1 AND ${eligible}`,
      )
      .bind(id, id),
    db
      .prepare(
        `UPDATE invoices SET
      invoice_number = COALESCE(invoice_number, printf('%010d', (SELECT next_number - 1 FROM invoice_sequence WHERE id = 1))),
      issue_date = COALESCE(issue_date, date('now')), status = CASE WHEN total_minor = 0 THEN 'paid' ELSE 'issued' END,
      customer_name_bg = (SELECT name_bg FROM customers WHERE id = customer_id),
      customer_name_en = (SELECT name_en FROM customers WHERE id = customer_id),
      customer_address_bg = (SELECT address_bg FROM customers WHERE id = customer_id),
      customer_address_en = (SELECT address_en FROM customers WHERE id = customer_id),
      customer_number = (SELECT number FROM customers WHERE id = customer_id),
      company_name_bg = (SELECT company_name_bg FROM settings WHERE id = 1),
      company_name_en = (SELECT company_name_en FROM settings WHERE id = 1),
      company_address_bg = (SELECT company_address_bg FROM settings WHERE id = 1),
      company_address_en = (SELECT company_address_en FROM settings WHERE id = 1),
      company_number = (SELECT company_number FROM settings WHERE id = 1),
      revision = revision + 1, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status = 'draft' AND (invoice_number IS NOT NULL OR changes() = 1)
        AND EXISTS (SELECT 1 FROM settings WHERE id = 1)
        AND EXISTS (SELECT 1 FROM invoice_items WHERE invoice_id = ?)`,
      )
      .bind(id, id),
  ]);
  if (!result[1]!.meta.changes) {
    await getInvoice(db, id); // Distinguish nonexistent IDs from workflow conflicts.
    fail(409, 'Invoice must be a draft with items and company settings to be issued');
  }
  return getInvoice(db, id);
}
export async function changeInvoiceStatus(
  db: D1Database,
  id: string,
  status: 'draft' | 'issued' | 'paid',
  revision: number,
) {
  const current = await getInvoice(db, id);
  if (current.revision !== revision || current.status === status) {
    fail(409, 'Invoice changed during this request; reload and retry');
  }
  const token = crypto.randomUUID();
  const forward = current.status === 'draft' && status !== 'draft';
  const removePayments = status === 'draft' || (current.status === 'paid' && status === 'issued');
  const result = await db.batch([
    db
      .prepare(
        `UPDATE invoice_sequence SET next_number = next_number + 1 WHERE id = 1 AND next_number <= ${MAX_INVOICE_NUMBER}
      AND ? = 1 AND EXISTS (SELECT 1 FROM invoices WHERE id = ? AND revision = ? AND status = 'draft' AND invoice_number IS NULL)
      AND EXISTS (SELECT 1 FROM settings WHERE id = 1) AND EXISTS (SELECT 1 FROM invoice_items WHERE invoice_id = ?)`,
      )
      .bind(forward ? 1 : 0, id, revision, id),
    db
      .prepare(
        `UPDATE invoices SET
      invoice_number = CASE WHEN ? = 1 THEN COALESCE(invoice_number, printf('%010d', (SELECT next_number - 1 FROM invoice_sequence WHERE id = 1))) ELSE invoice_number END,
      issue_date = CASE WHEN ? = 1 THEN COALESCE(issue_date, date('now')) ELSE issue_date END,
      customer_name_bg = CASE WHEN ? = 1 THEN (SELECT name_bg FROM customers WHERE id = customer_id) ELSE customer_name_bg END,
      customer_name_en = CASE WHEN ? = 1 THEN (SELECT name_en FROM customers WHERE id = customer_id) ELSE customer_name_en END,
      customer_address_bg = CASE WHEN ? = 1 THEN (SELECT address_bg FROM customers WHERE id = customer_id) ELSE customer_address_bg END,
      customer_address_en = CASE WHEN ? = 1 THEN (SELECT address_en FROM customers WHERE id = customer_id) ELSE customer_address_en END,
      customer_number = CASE WHEN ? = 1 THEN (SELECT number FROM customers WHERE id = customer_id) ELSE customer_number END,
      company_name_bg = CASE WHEN ? = 1 THEN (SELECT company_name_bg FROM settings WHERE id = 1) ELSE company_name_bg END,
      company_name_en = CASE WHEN ? = 1 THEN (SELECT company_name_en FROM settings WHERE id = 1) ELSE company_name_en END,
      company_address_bg = CASE WHEN ? = 1 THEN (SELECT company_address_bg FROM settings WHERE id = 1) ELSE company_address_bg END,
      company_address_en = CASE WHEN ? = 1 THEN (SELECT company_address_en FROM settings WHERE id = 1) ELSE company_address_en END,
      company_number = CASE WHEN ? = 1 THEN (SELECT company_number FROM settings WHERE id = 1) ELSE company_number END,
      status = ?, mutation_token = ?, revision = revision + 1, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND revision = ? AND status = ?
      AND (? = 0 OR ((invoice_number IS NOT NULL OR changes() = 1) AND EXISTS (SELECT 1 FROM settings WHERE id = 1) AND EXISTS (SELECT 1 FROM invoice_items WHERE invoice_id = ?)))`,
      )
      .bind(
        ...Array(12).fill(forward ? 1 : 0),
        status,
        token,
        id,
        revision,
        current.status,
        forward ? 1 : 0,
        id,
      ),
    db
      .prepare(
        `DELETE FROM payments WHERE invoice_id = ? AND ? = 1
      AND EXISTS (SELECT 1 FROM invoices WHERE id = ? AND mutation_token = ?)`,
      )
      .bind(id, removePayments ? 1 : 0, id, token),
    db
      .prepare(
        `INSERT INTO payments (id, invoice_id, amount_minor, paid_at, reference)
      SELECT ?, id, total_minor - COALESCE((SELECT SUM(amount_minor) FROM payments WHERE invoice_id = invoices.id), 0), CURRENT_TIMESTAMP, NULL
      FROM invoices WHERE id = ? AND mutation_token = ? AND ? = 'paid'
      AND total_minor > COALESCE((SELECT SUM(amount_minor) FROM payments WHERE invoice_id = invoices.id), 0)`,
      )
      .bind(crypto.randomUUID(), id, token, status),
  ]);
  if (!result[1]!.meta.changes) {
    fail(409, 'Invoice changed or cannot be issued; reload and retry');
  }
  return getInvoice(db, id);
}
export async function createPayment(
  db: D1Database,
  id: string,
  input: z.infer<typeof PaymentInput>,
) {
  const paymentId = crypto.randomUUID();
  const paidAt = (input.paidAt ? new Date(input.paidAt) : new Date())
    .toISOString()
    .replace('T', ' ')
    .slice(0, 19);
  const result = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `INSERT INTO payments (id, invoice_id, amount_minor, paid_at, reference)
      SELECT ?, id, ?, ?, ? FROM invoices WHERE id = ? AND status = 'issued'
      AND ? <= total_minor - COALESCE((SELECT SUM(amount_minor) FROM payments WHERE invoice_id = ?), 0)`,
      )
      .bind(
        paymentId,
        minor(input.amount),
        paidAt,
        input.reference ?? null,
        id,
        minor(input.amount),
        id,
      ),
    db
      .prepare(
        `UPDATE invoices SET status = CASE WHEN total_minor =
      COALESCE((SELECT SUM(amount_minor) FROM payments WHERE invoice_id = ?), 0) THEN 'paid' ELSE 'issued' END,
      revision = revision + 1, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND status = 'issued' AND EXISTS (SELECT 1 FROM payments WHERE id = ?)`,
      )
      .bind(id, id, paymentId),
    db.prepare('SELECT * FROM payments WHERE id = ?').bind(paymentId),
  ]);
  if (!result[0]!.meta.changes) {
    await getInvoice(db, id);
    fail(409, 'Payments require an issued invoice and cannot exceed its outstanding balance');
  }
  return paymentResult(result[2]!.results[0] as unknown as PaymentRow);
}
export async function getPayments(db: D1Database, id: string) {
  const [invoice, payments] = await db.batch<Record<string, unknown>>([
    db.prepare('SELECT id FROM invoices WHERE id = ?').bind(id),
    db
      .prepare('SELECT * FROM payments WHERE invoice_id = ? ORDER BY paid_at, created_at, id')
      .bind(id),
  ]);
  if (!invoice!.results.length) {
    fail(404, 'Invoice not found');
  }
  return (payments!.results as unknown as PaymentRow[]).map(paymentResult);
}
export async function getDashboard(db: D1Database) {
  const [counts, totals, settings] = await db.batch<Record<string, unknown>>([
    db.prepare(
      'SELECT (SELECT COUNT(*) FROM customers) AS customerCount, (SELECT COUNT(*) FROM invoices) AS invoiceCount',
    ),
    db.prepare(`SELECT currency, SUM(total_minor - COALESCE(
      (SELECT SUM(amount_minor) FROM payments WHERE invoice_id = invoices.id), 0)) AS outstanding_minor
      FROM invoices WHERE status = 'issued' GROUP BY currency ORDER BY currency`),
    db.prepare('SELECT currency FROM settings WHERE id = 1'),
  ]);
  const currency = settings!.results[0]?.currency as string | undefined;
  const outstandingByCurrency = totals!.results.map((row) => ({
    currency: String(row.currency),
    outstandingTotal: major(Number(row.outstanding_minor)),
  }));
  return {
    customerCount: Number(counts!.results[0]!.customerCount),
    invoiceCount: Number(counts!.results[0]!.invoiceCount),
    currency: currency ?? null,
    outstandingTotal:
      outstandingByCurrency.find((row) => row.currency === currency)?.outstandingTotal ?? 0,
    outstandingByCurrency,
  };
}
