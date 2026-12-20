import { describe, expect, it, vi } from 'vitest';
import { invoicePrintTitle, printInvoice } from './print';

describe('invoice PDF titles', () => {
  it('uses at least three digits without truncating larger numbers', () => {
    expect(invoicePrintTitle({ invoiceNumber: '0000000032' }, 'en', false)).toBe('032-en-both');
    expect(invoicePrintTitle({ invoiceNumber: '0000000032' }, 'bg', false)).toBe('032-bg-both');
    expect(invoicePrintTitle({ invoiceNumber: '0000000032' }, 'en', true)).toBe('032');
    expect(invoicePrintTitle({ invoiceNumber: '0000001234' }, 'en', true)).toBe('1234');
    expect(invoicePrintTitle({ invoiceNumber: null }, 'bg', false)).toBe('draft-bg-both');
  });
  it('sets the title during printing and restores it afterwards', () => {
    document.title = 'Ledger — Invoices';
    const print = vi.spyOn(window, 'print').mockImplementation(() => {
      expect(document.title).toBe('032-bg-both');
      window.dispatchEvent(new Event('afterprint'));
    });
    printInvoice({ invoiceNumber: '0000000032' }, 'bg', false);
    expect(document.title).toBe('Ledger — Invoices');
    print.mockRestore();
  });
});
