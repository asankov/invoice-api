-- Rebuild the tables to allow absent Bulgarian translations.
-- Back up children before dropping parents to preserve invoice items and payments.

CREATE TABLE _language_backup_customers AS SELECT * FROM customers;

CREATE TABLE _language_backup_settings AS SELECT * FROM settings;

CREATE TABLE _language_backup_invoices AS SELECT * FROM invoices;

CREATE TABLE _language_backup_invoice_items AS SELECT * FROM invoice_items;

CREATE TABLE _language_backup_payments AS SELECT * FROM payments;

CREATE TABLE _language_backup_products AS SELECT * FROM products;

DROP TABLE products;

DROP TABLE payments;

DROP TABLE invoice_items;

DROP TABLE invoices;

DROP TABLE settings;

DROP TABLE customers;

CREATE TABLE customers (
  id TEXT PRIMARY KEY NOT NULL,
  name_bg TEXT CHECK (length(trim(name_bg)) > 0),
  name_en TEXT NOT NULL CHECK (length(trim(name_en)) > 0),
  address_bg TEXT CHECK (length(trim(address_bg)) > 0),
  address_en TEXT CHECK (length(trim(address_en)) > 0),
  number TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

INSERT INTO customers (id, name_bg, name_en, address_bg, address_en, number, created_at, updated_at) SELECT id, name_bg, name_en, address_bg, address_en, number, created_at, updated_at FROM _language_backup_customers;

CREATE TABLE settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  company_name_bg TEXT CHECK (length(trim(company_name_bg)) > 0),
  company_name_en TEXT NOT NULL CHECK (length(trim(company_name_en)) > 0),
  company_address_bg TEXT CHECK (length(trim(company_address_bg)) > 0),
  company_address_en TEXT CHECK (length(trim(company_address_en)) > 0),
  company_number TEXT,
  currency TEXT NOT NULL DEFAULT 'EUR'
    CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

INSERT INTO settings (id, company_name_bg, company_name_en, company_address_bg, company_address_en, company_number, currency, created_at, updated_at) SELECT id, company_name_bg, company_name_en, company_address_bg, company_address_en, company_number, currency, created_at, updated_at FROM _language_backup_settings;

CREATE TABLE invoices (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
  invoice_number TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'issued', 'paid')),
  currency TEXT NOT NULL CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  issue_date TEXT,
  due_date TEXT,
  subtotal_minor INTEGER NOT NULL DEFAULT 0 CHECK (subtotal_minor >= 0),
  tax_minor INTEGER NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor INTEGER NOT NULL DEFAULT 0 CHECK (total_minor >= 0),
  notes TEXT,
  -- Populate these snapshots when issuing an invoice.
  customer_name_bg TEXT,
  customer_name_en TEXT,
  customer_address_bg TEXT CHECK (length(trim(customer_address_bg)) > 0),
  customer_address_en TEXT CHECK (length(trim(customer_address_en)) > 0),
  customer_number TEXT,
  company_name_bg TEXT,
  company_name_en TEXT,
  company_address_bg TEXT CHECK (length(trim(company_address_bg)) > 0),
  company_address_en TEXT CHECK (length(trim(company_address_en)) > 0),
  company_number TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revision INTEGER NOT NULL DEFAULT 0 CHECK (revision >= 0),
  mutation_token TEXT,
  CHECK (total_minor = subtotal_minor + tax_minor),
  CHECK (
    status = 'draft' OR (
      invoice_number IS NOT NULL AND issue_date IS NOT NULL
      AND customer_name_en IS NOT NULL
      AND length(trim(customer_name_en)) > 0
      AND company_name_en IS NOT NULL
      AND length(trim(company_name_en)) > 0
    )
  )
) STRICT;

INSERT INTO invoices (id, customer_id, invoice_number, status, currency, issue_date, due_date, subtotal_minor, tax_minor, total_minor, notes, customer_name_bg, customer_name_en, customer_address_bg, customer_address_en, customer_number, company_name_bg, company_name_en, company_address_bg, company_address_en, company_number, created_at, updated_at, revision, mutation_token) SELECT id, customer_id, invoice_number, status, currency, issue_date, due_date, subtotal_minor, tax_minor, total_minor, notes, customer_name_bg, customer_name_en, customer_address_bg, customer_address_en, customer_number, company_name_bg, company_name_en, company_address_bg, company_address_en, company_number, created_at, updated_at, revision, mutation_token FROM _language_backup_invoices;

CREATE TABLE invoice_items (
  id TEXT PRIMARY KEY NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  -- Independent snapshots preserve invoice text after catalog changes.
  description_bg TEXT CHECK (length(trim(description_bg)) > 0),
  description_en TEXT NOT NULL CHECK (length(trim(description_en)) > 0),
  quantity REAL NOT NULL CHECK (quantity > 0),
  unit_price_minor INTEGER NOT NULL CHECK (unit_price_minor >= 0),
  -- Rounded line totals are calculated by the application.
  subtotal_minor INTEGER NOT NULL CHECK (subtotal_minor >= 0),
  tax_minor INTEGER NOT NULL DEFAULT 0 CHECK (tax_minor >= 0),
  total_minor INTEGER NOT NULL CHECK (total_minor >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  tax_rate REAL NOT NULL DEFAULT 0 CHECK (tax_rate >= 0 AND tax_rate <= 100),
  product_id TEXT,
  currency TEXT NOT NULL DEFAULT 'EUR'
  CHECK (currency GLOB '[A-Z][A-Z][A-Z]'),
  UNIQUE (invoice_id, position),
  CHECK (total_minor = subtotal_minor + tax_minor)
) STRICT;

INSERT INTO invoice_items (id, invoice_id, position, description_bg, description_en, quantity, unit_price_minor, subtotal_minor, tax_minor, total_minor, created_at, updated_at, tax_rate, product_id, currency) SELECT id, invoice_id, position, description_bg, description_en, quantity, unit_price_minor, subtotal_minor, tax_minor, total_minor, created_at, updated_at, tax_rate, product_id, currency FROM _language_backup_invoice_items;

CREATE TABLE payments (
  id TEXT PRIMARY KEY NOT NULL,
  invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  -- Payments use the referenced invoice's currency.
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0),
  paid_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reference TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

INSERT INTO payments (id, invoice_id, amount_minor, paid_at, reference, created_at) SELECT id, invoice_id, amount_minor, paid_at, reference, created_at FROM _language_backup_payments;

CREATE TABLE products (
  id TEXT PRIMARY KEY NOT NULL,
  name_bg TEXT CHECK (length(trim(name_bg)) > 0),
  name_en TEXT NOT NULL CHECK (length(trim(name_en)) > 0),
  price_minor INTEGER NOT NULL CHECK (price_minor >= 0 AND price_minor <= 1000000000000),
  currency TEXT NOT NULL CHECK (currency IN ('USD', 'EUR')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

INSERT INTO products (id, name_bg, name_en, price_minor, currency, created_at, updated_at) SELECT id, name_bg, name_en, price_minor, currency, created_at, updated_at FROM _language_backup_products;

CREATE INDEX invoices_customer_id_idx ON invoices(customer_id);

CREATE INDEX invoices_status_due_date_idx ON invoices(status, due_date);

CREATE INDEX payments_invoice_id_paid_at_idx ON payments(invoice_id, paid_at);

DROP TABLE _language_backup_customers;

DROP TABLE _language_backup_settings;

DROP TABLE _language_backup_invoices;

DROP TABLE _language_backup_invoice_items;

DROP TABLE _language_backup_payments;

DROP TABLE _language_backup_products;
