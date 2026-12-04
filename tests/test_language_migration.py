import sqlite3
import unittest
from pathlib import Path

MIGRATIONS = Path(__file__).resolve().parents[1] / 'migrations'


class LanguageMigrationTests(unittest.TestCase):
    def test_upgrade_preserves_records_snapshots_payments_and_foreign_keys(self):
        db = sqlite3.connect(':memory:')
        self.addCleanup(db.close)
        db.execute('PRAGMA foreign_keys = ON')
        for migration in sorted(MIGRATIONS.glob('*.sql')):
            if migration.name < '0004':
                db.executescript(migration.read_text())
        db.execute("INSERT INTO customers (id, name_bg, name_en) VALUES ('c', 'Клиент', 'Customer')")
        db.execute("INSERT INTO settings (id, company_name_bg, company_name_en) VALUES (1, 'Фирма', 'Company')")
        db.execute("INSERT INTO products (id, name_bg, name_en, price_minor, currency) VALUES ('p', 'Услуга', 'Service', 100, 'EUR')")
        db.execute("""INSERT INTO invoices
            (id, customer_id, currency, status, invoice_number, issue_date,
             customer_name_bg, customer_name_en, company_name_bg, company_name_en,
             subtotal_minor, total_minor, revision, mutation_token)
            VALUES ('i', 'c', 'EUR', 'paid', '1', '2026-12-04', 'Клиент', 'Customer',
                    'Фирма', 'Company', 100, 100, 3, 'token')""")
        db.execute("""INSERT INTO invoice_items
            (id, invoice_id, position, description_bg, description_en, quantity,
             unit_price_minor, subtotal_minor, total_minor, product_id, currency)
            VALUES ('line', 'i', 0, 'Услуга', 'Service', 1, 100, 100, 100, 'p', 'EUR')""")
        db.execute("INSERT INTO payments (id, invoice_id, amount_minor) VALUES ('pay', 'i', 100)")
        tables = ['customers', 'settings', 'products', 'invoices', 'invoice_items', 'payments', 'invoice_sequence']
        before = {table: db.execute(f'SELECT * FROM {table}').fetchall() for table in tables}
        db.commit()
        # D1 applies a migration in a transaction with foreign keys enabled.
        db.executescript('BEGIN;\n' + (MIGRATIONS / '0004_optional_bulgarian.sql').read_text() + '\nCOMMIT;')
        for table in tables:
            self.assertEqual(db.execute(f'SELECT * FROM {table}').fetchall(), before[table], table)
        self.assertEqual(db.execute('PRAGMA foreign_key_check').fetchall(), [])
        db.execute('UPDATE customers SET name_bg = NULL')
        db.execute('UPDATE settings SET company_name_bg = NULL')
        db.execute('UPDATE products SET name_bg = NULL')
        db.execute('UPDATE invoice_items SET description_bg = NULL')
        db.execute('UPDATE invoices SET customer_name_bg = NULL, company_name_bg = NULL')
        with self.assertRaises(sqlite3.IntegrityError):
            db.execute('UPDATE invoices SET customer_name_en = NULL')
        db.execute('DELETE FROM payments')
        db.execute('DELETE FROM invoices')
        self.assertEqual(db.execute('SELECT COUNT(*) FROM invoice_items').fetchone()[0], 0)


if __name__ == '__main__':
    unittest.main()
