ALTER TABLE settings ADD COLUMN payment_methods TEXT CHECK (payment_methods IS NULL OR json_valid(payment_methods));
-- A missing snapshot means the invoice predates payment method selection.
ALTER TABLE invoices ADD COLUMN payment_method TEXT CHECK (payment_method IS NULL OR json_valid(payment_method));
