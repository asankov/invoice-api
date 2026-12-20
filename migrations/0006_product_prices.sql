-- The primary price keeps its original currency. The optional second price
-- is in the other supported currency (USD or EUR).
ALTER TABLE products ADD COLUMN alternate_price_minor INTEGER
  CHECK (alternate_price_minor BETWEEN 0 AND 1000000000000);
