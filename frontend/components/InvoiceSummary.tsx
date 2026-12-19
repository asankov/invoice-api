import { invoiceSummary, money } from '../lib/format';
import type { Invoice } from '../lib/types';

export default function InvoiceSummary({ invoices }: { invoices: Invoice[] }) {
  const totals = invoiceSummary(invoices.filter((invoice) => invoice.status !== 'draft'));
  if (!totals.size) {
    return null;
  }
  const text = (field: 'invoiced' | 'outstanding' | 'paid') =>
    [...totals]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([code, amounts]) => money(amounts[field] / 100, code))
      .join(' / ');
  return (
    <section className="summary" aria-label="Invoice overview">
      <div>
        <span>Total invoiced</span>
        <strong>{text('invoiced')}</strong>
      </div>
      <div>
        <span>Outstanding</span>
        <strong>{text('outstanding')}</strong>
      </div>
      <div>
        <span>Paid</span>
        <strong>{text('paid')}</strong>
      </div>
    </section>
  );
}
