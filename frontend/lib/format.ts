import type { Customer, Invoice, InvoiceDraft } from './types';

export const money = (value: number, currency: string) =>
  new Intl.NumberFormat('en', { style: 'currency', currency }).format(value);
export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();
export const customerFor = (invoice: Invoice, customers: Customer[]) =>
  invoice.customer ?? customers.find((customer) => customer.id === invoice.customerId);
export const customerName = (invoice: Invoice, customers: Customer[]) =>
  customerFor(invoice, customers)?.name.en || invoice.customerId;
export const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : 'Something went wrong. Please try again.';

// Match the API's per-line half-up rounding, using integer arithmetic.
export function totalFor(items: InvoiceDraft['items']) {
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

export function invoiceSummary(
  invoices: Pick<Invoice, 'currency' | 'status' | 'total' | 'paidTotal' | 'outstandingTotal'>[],
) {
  const totals = new Map<string, { invoiced: number; outstanding: number; paid: number }>();
  for (const invoice of invoices) {
    const amounts = totals.get(invoice.currency) ?? { invoiced: 0, outstanding: 0, paid: 0 };
    if (invoice.status !== 'draft') {
      amounts.invoiced += Math.round(invoice.total * 100);
    }
    if (invoice.status === 'issued') {
      amounts.outstanding += Math.round(invoice.outstandingTotal * 100);
    }
    amounts.paid += Math.round(invoice.paidTotal * 100);
    totals.set(invoice.currency, amounts);
  }
  return totals;
}
