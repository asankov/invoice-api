import { invoiceSummary, money } from '../lib/format';
import type { Invoice } from '../lib/types';

export default function InvoiceSummary({
  invoices,
  currency,
}: {
  invoices: Invoice[];
  currency: string;
}) {
  const totals = invoiceSummary(invoices);
  const text = (field: 'invoiced' | 'outstanding' | 'paid') =>
    totals.size
      ? [...totals]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([code, amounts]) => money(amounts[field] / 100, code))
          .join(' / ')
      : money(0, currency);
  return (
    <section className="summary" aria-label="Invoice overview">
      <div>
        <span>Total invoiced</span>
        <strong>{text('invoiced')}</strong>
        <small>Issued invoices, grouped by currency</small>
      </div>
      <div>
        <span>Outstanding</span>
        <strong>{text('outstanding')}</strong>
        <small>Awaiting payment</small>
      </div>
      <div>
        <span>Paid</span>
        <strong>{text('paid')}</strong>
        <small>Money received</small>
      </div>
    </section>
  );
}
