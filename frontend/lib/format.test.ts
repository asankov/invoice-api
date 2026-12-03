import { expect, it } from 'vitest';
import { invoiceSummary, totalFor } from './format';

it('rounds each line half up and tolerates incomplete input', () => {
  const line = (quantity: number, unitPrice: number) => ({
    description: { en: '', bg: '' },
    quantity,
    unitPrice,
  });
  expect(totalFor([line(1.5, 0.67), line(1.5, 0.67)])).toBe(2.02);
  expect(totalFor([line(NaN, NaN), line(1, 0)])).toBe(0);
});

it('keeps summary currencies separate and excludes drafts from billed amounts', () => {
  const base = { status: 'issued' as const, total: 0.1, paidTotal: 0.05, outstandingTotal: 0.05 };
  const totals = invoiceSummary([
    { ...base, currency: 'EUR' },
    { ...base, currency: 'EUR', total: 0.2 },
    { ...base, currency: 'EUR', status: 'draft', total: 100, paidTotal: 0 },
    { ...base, currency: 'USD', status: 'paid', total: 5, paidTotal: 5, outstandingTotal: 0 },
  ]);
  expect(totals.get('EUR')).toEqual({ invoiced: 30, outstanding: 10, paid: 10 });
  expect(totals.get('USD')).toEqual({ invoiced: 500, outstanding: 0, paid: 500 });
});
