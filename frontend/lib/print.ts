import type { Invoice } from './types';

let restorePending: (() => void) | undefined;

export function invoicePrintTitle(
  invoice: Pick<Invoice, 'invoiceNumber'>,
  language: 'en' | 'bg',
  originalOnly: boolean,
) {
  const number = invoice.invoiceNumber?.replace(/^0+(?=\d)/, '').padStart(3, '0') ?? 'draft';
  return originalOnly ? number : `${number}-${language}-both`;
}

export function printInvoice(
  invoice: Pick<Invoice, 'invoiceNumber'>,
  language: 'en' | 'bg',
  originalOnly: boolean,
) {
  restorePending?.();
  const previous = document.title;
  const title = invoicePrintTitle(invoice, language, originalOnly);
  document.title = title;
  const restore = () => {
    window.removeEventListener('afterprint', restore);
    if (document.title === title) {
      document.title = previous;
    }
    if (restorePending === restore) {
      restorePending = undefined;
    }
  };
  restorePending = restore;
  window.addEventListener('afterprint', restore);
  try {
    window.print();
  } catch (error) {
    restore();
    throw error;
  }
}
