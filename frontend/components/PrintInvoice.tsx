import { customerFor } from '../lib/format';
import type { Customer, Invoice, Settings } from '../lib/types';

const small = [
  '',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];
const tens = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function words(value: number): string {
  if (value < 20) {
    return small[value] ?? '';
  }
  if (value < 100) {
    return `${tens[Math.floor(value / 10)]}${value % 10 ? `-${small[value % 10]}` : ''}`;
  }
  if (value < 1000) {
    return `${small[Math.floor(value / 100)]} hundred${value % 100 ? ` ${words(value % 100)}` : ''}`;
  }
  for (const [size, label] of [
    [1_000_000_000, 'billion'],
    [1_000_000, 'million'],
    [1000, 'thousand'],
  ] as const) {
    if (value >= size) {
      return `${words(Math.floor(value / size))} ${label}${value % size ? ` ${words(value % size)}` : ''}`;
    }
  }
  return '';
}
function amountWords(value: number, currency: string) {
  const minor = Math.round(value * 100);
  const text = words(Math.floor(minor / 100)) || 'zero';
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} ${currency}${minor % 100 ? ` and ${String(minor % 100).padStart(2, '0')}/100` : ''}`;
}
const amount = (value: number, currency: string) => `${value.toFixed(2)} ${currency}`;
const date = (value: string | null) => (value ? value.split('-').reverse().join('.') : '');

export default function PrintInvoice({
  invoice,
  customers,
  settings,
}: {
  invoice: Invoice;
  customers: Customer[];
  settings: Settings | null;
}) {
  const customer = customerFor(invoice, customers);
  const company =
    invoice.company ??
    (invoice.status === 'draft' && settings
      ? {
          name: settings.companyName,
          address: settings.companyAddress,
          number: settings.companyNumber,
        }
      : null);
  const parties = [
    { label: 'CUSTOMER', party: customer },
    { label: 'SUPPLIER', party: company },
  ];
  return (
    <article className="print-invoice">
      <div className="print-parties">
        {parties.map(({ label, party }) => (
          <section key={label}>
            <h2>{label}</h2>
            <div className="print-party-content">
              <strong>{party?.name.en || (label === 'CUSTOMER' ? invoice.customerId : '')}</strong>
              {party?.address?.en && <div className="print-address">{party.address.en}</div>}
              {party?.number && (
                <div>
                  <strong>Company reg. number:</strong> {party.number}
                </div>
              )}
            </div>
          </section>
        ))}
      </div>
      <div className="print-title">
        <div>
          <strong>INVOICE №</strong> {invoice.invoiceNumber || 'DRAFT'}
        </div>
        <strong>{invoice.status === 'draft' ? 'DRAFT' : 'ORIGINAL'}</strong>
      </div>
      <div className="print-dates">
        <span>Issue date: {invoice.issueDate && <strong>{date(invoice.issueDate)}</strong>}</span>
        {invoice.dueDate && (
          <span>
            Due date: <strong>{date(invoice.dueDate)}</strong>
          </span>
        )}
      </div>
      <table className="print-items">
        <thead>
          <tr>
            <th aria-label="Line number"></th>
            <th>Item</th>
            <th>Quantity</th>
            <th>Unit Price</th>
            <th>Line total</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, index) => (
            <tr key={item.id}>
              <td>{index + 1}.</td>
              <td>{item.description.en}</td>
              <td>
                {Number(item.quantity.toFixed(6)).toFixed(
                  item.quantity % 1
                    ? Math.max(2, (String(item.quantity).split('.')[1] || '').length)
                    : 2,
                )}{' '}
                pcs.
              </td>
              <td>{amount(item.unitPrice, invoice.currency)}</td>
              <td>{amount(item.subtotal, invoice.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="print-bottom">
        <div>
          <div>Amount in words:</div>
          <div className="print-shade print-words">
            {amountWords(invoice.total, invoice.currency)}
          </div>
          {invoice.tax === 0 && (
            <>
              <div>Reason for non-charge of VAT:</div>
              <div className="print-shade print-words">Art. 113, para. 9 of the VAT Act</div>
            </>
          )}
          {invoice.notes && (
            <>
              <div>Notes:</div>
              <div className="print-shade print-notes">{invoice.notes}</div>
            </>
          )}
          {invoice.paymentMethod && (
            <div className="print-payment">
              <div>
                Payment Method:
                <br />
                <strong className="print-shade">
                  {invoice.paymentMethod.type === 'cash' ? 'cash' : 'bank transfer'}
                </strong>
              </div>
              {invoice.paymentMethod.type === 'bankTransfer' && (
                <div className="print-bank">
                  <strong>Bank:</strong>
                  <span>{invoice.paymentMethod.bank}</span>
                  <strong>IBAN:</strong>
                  <span>{invoice.paymentMethod.iban}</span>
                  <strong>BIC/SWIFT:</strong>
                  <span>{invoice.paymentMethod.bic}</span>
                </div>
              )}
            </div>
          )}
        </div>
        <div className="print-totals">
          <span>VAT base:</span>
          <strong>{amount(invoice.subtotal, invoice.currency)}</strong>
          <span>VAT amount:</span>
          <strong>{amount(invoice.tax, invoice.currency)}</strong>
          <span>Total due:</span>
          <strong>{amount(invoice.total, invoice.currency)}</strong>
        </div>
      </div>
      <div className="print-signatures">
        <div>
          Received by: <strong>{customer?.name.en}</strong>
        </div>
        <div>
          Issued by: <strong>{company?.name.en}</strong>
        </div>
      </div>
    </article>
  );
}
