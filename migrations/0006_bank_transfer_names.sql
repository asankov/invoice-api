ALTER TABLE payment_methods ADD COLUMN nickname TEXT;
ALTER TABLE payment_methods ADD COLUMN bank_bg TEXT;
ALTER TABLE invoices ADD COLUMN payment_bank_bg TEXT;
