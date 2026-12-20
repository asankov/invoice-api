import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Invoice } from '../lib/types';
import { bulgarianAmountWords } from '../lib/bulgarian-words';
import PrintInvoice from './PrintInvoice';

const invoice = {
  id: '1',
  customerId: 'customer',
  invoiceNumber: '0000000032',
  status: 'issued',
  issueDate: '2026-09-30',
  dueDate: null,
  currency: 'USD',
  subtotal: 8446.38,
  tax: 0,
  total: 8446.38,
  notes: null,
  company: {
    name: { en: 'Anton Sankov', bg: 'Антон Санков' },
    address: { en: 'Sofia', bg: 'София' },
    number: '123',
  },
  customer: {
    name: { en: 'Field Materials', bg: null },
    address: { en: 'Charlotte', bg: null },
    number: null,
  },
  paymentMethod: {
    type: 'bankTransfer',
    bank: 'DSK Bank',
    bankBg: 'Банка ДСК',
    iban: 'BG123',
    bic: 'BIC',
  },
  items: [
    {
      id: '1',
      description: { en: 'Consultancy', bg: 'Консултантски услуги' },
      quantity: 1,
      unitPrice: 8386.38,
      subtotal: 8386.38,
      taxRate: 0,
    },
    {
      id: '2',
      description: { en: 'Equipment', bg: null },
      quantity: 1,
      unitPrice: 60,
      subtotal: 60,
      taxRate: 0,
    },
  ],
} as Invoice;

describe('Bulgarian invoice printing', () => {
  it('uses Bulgarian fields with English fallbacks and the translated reference labels', () => {
    const { container } = render(
      <PrintInvoice invoice={invoice} customers={[]} settings={null} language="bg" copy />,
    );
    expect(screen.getByText('ПОЛУЧАТЕЛ')).toBeTruthy();
    expect(screen.getByText('ДОСТАВЧИК')).toBeTruthy();
    expect(screen.getByText('КОПИЕ')).toBeTruthy();
    expect(screen.getAllByText('Антон Санков')).toHaveLength(2);
    expect(screen.getByText('София')).toBeTruthy();
    expect(screen.getAllByText('Field Materials')).toHaveLength(2);
    expect(screen.getByText('Charlotte')).toBeTruthy();
    expect(screen.getByText('Консултантски услуги')).toBeTruthy();
    expect(screen.getByText('Equipment')).toBeTruthy();
    expect(screen.getByText('Банка ДСК')).toBeTruthy();
    expect(screen.getByText('чл.113 ал.9 от ЗДДС')).toBeTruthy();
    expect(
      screen.getByText(
        'Осем хиляди четиристотин четиридесет и шест долара и тридесет и осем цента',
      ),
    ).toBeTruthy();
    expect(
      within(container.querySelector('.print-totals') as HTMLElement).getByText('0 %'),
    ).toBeTruthy();
  });
  it('keeps English output and omits the non-charge reason when VAT is charged', () => {
    render(<PrintInvoice invoice={{ ...invoice, tax: 2 }} customers={[]} settings={null} />);
    expect(screen.getByText('CUSTOMER')).toBeTruthy();
    expect(screen.getByText('Consultancy')).toBeTruthy();
    expect(screen.queryByText('Reason for non-charge of VAT:')).toBeNull();
  });
  it('writes singulars, zero and fractional currency amounts', () => {
    expect(bulgarianAmountWords(0, 'USD')).toBe('Нула долара');
    expect(bulgarianAmountWords(1.01, 'USD')).toBe('Един долар и един цент');
    expect(bulgarianAmountWords(2002.2, 'EUR')).toBe('Две хиляди и два евро и двадесет цента');
  });
});
