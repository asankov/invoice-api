-- Cash is always available and is the default when no transfer is selected.
CREATE TABLE payment_methods (
  id TEXT PRIMARY KEY NOT NULL CHECK (id <> 'cash' AND length(trim(id)) > 0),
  settings_id INTEGER NOT NULL DEFAULT 1 REFERENCES settings(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  bank TEXT NOT NULL CHECK (length(trim(bank)) > 0),
  iban TEXT NOT NULL CHECK (length(trim(iban)) > 0),
  bic TEXT NOT NULL CHECK (length(trim(bic)) > 0),
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  UNIQUE (settings_id, position)
);

CREATE UNIQUE INDEX payment_methods_one_default ON payment_methods(settings_id) WHERE is_default = 1;

-- Snapshot the selected account independently of subsequent edits or removal.
-- NULL identifies invoices created before payment method selection.
ALTER TABLE invoices ADD COLUMN payment_bank TEXT;
ALTER TABLE invoices ADD COLUMN payment_iban TEXT;
ALTER TABLE invoices ADD COLUMN payment_bic TEXT;
ALTER TABLE invoices ADD COLUMN payment_method_id TEXT CHECK (
  ((payment_method_id IS NULL OR payment_method_id = 'cash')
    AND payment_bank IS NULL AND payment_iban IS NULL AND payment_bic IS NULL)
  OR (payment_method_id IS NOT NULL AND payment_method_id <> 'cash'
    AND payment_bank IS NOT NULL AND payment_iban IS NOT NULL AND payment_bic IS NOT NULL)
);
