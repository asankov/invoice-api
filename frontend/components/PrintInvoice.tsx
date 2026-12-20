import { customerFor } from '../lib/format';
import { bulgarianAmountWords } from '../lib/bulgarian-words';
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
  language = 'en',
  copy = false,
}: {
  invoice: Invoice;
  customers: Customer[];
  settings: Settings | null;
  language?: 'en' | 'bg';
  copy?: boolean;
}) {
  const bg = language === 'bg';
  const label = (english: string, bulgarian: string) => (bg ? bulgarian : english);
  const translated = (
    text: { en?: string | null | undefined; bg?: string | null | undefined } | null | undefined,
  ) => (bg && text?.bg?.trim() ? text.bg : text?.en) || '';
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
    { label: label('CUSTOMER', 'ПОЛУЧАТЕЛ'), party: customer },
    { label: label('SUPPLIER', 'ДОСТАВЧИК'), party: company },
  ];
  return (
    <article className={`print-invoice${copy ? ' print-copy' : ''}`} lang={language}>
      <div className="print-parties">
        {parties.map(({ label: partyLabel, party }) => (
          <section key={partyLabel}>
            <h2>{partyLabel}</h2>
            <div className="print-party-content">
              <strong>
                {translated(party?.name) || (party === customer ? invoice.customerId : '')}
              </strong>
              {translated(party?.address) && (
                <div className="print-address">{translated(party?.address)}</div>
              )}
              {party?.number && (
                <div>
                  <strong>{label('Company reg. number:', 'ЕИК/Булстат:')}</strong> {party.number}
                </div>
              )}
            </div>
          </section>
        ))}
      </div>
      <div className="print-title">
        <div>
          <strong>{label('INVOICE №', 'ФАКТУРА №')}</strong>{' '}
          {invoice.invoiceNumber || label('DRAFT', 'ЧЕРНОВА')}
        </div>
        <strong>
          {invoice.status === 'draft'
            ? copy
              ? label('DRAFT COPY', 'ЧЕРНОВА · КОПИЕ')
              : label('DRAFT ORIGINAL', 'ЧЕРНОВА · ОРИГИНАЛ')
            : copy
              ? label('COPY', 'КОПИЕ')
              : label('ORIGINAL', 'ОРИГИНАЛ')}
        </strong>
      </div>
      <div className="print-dates">
        <span>
          {label('Issue date:', 'Дата на издаване:')}{' '}
          {invoice.issueDate && <strong>{date(invoice.issueDate)}</strong>}
        </span>
        {invoice.dueDate && (
          <span>
            {label('Due date:', 'Падеж:')} <strong>{date(invoice.dueDate)}</strong>
          </span>
        )}
      </div>
      <table className="print-items">
        <thead>
          <tr>
            <th aria-label="Line number"></th>
            <th>{label('Item', 'Артикул')}</th>
            <th>{label('Quantity', 'Количество')}</th>
            <th>{label('Unit Price', 'Ед. цена')}</th>
            <th>{label('Line total', 'Стойност')}</th>
          </tr>
        </thead>
        <tbody>
          {invoice.items.map((item, index) => (
            <tr key={item.id}>
              <td>{index + 1}.</td>
              <td>{translated(item.description)}</td>
              <td>
                {Number(item.quantity.toFixed(6)).toFixed(
                  item.quantity % 1
                    ? Math.max(2, (String(item.quantity).split('.')[1] || '').length)
                    : 2,
                )}{' '}
                {label('pcs.', 'бр.')}
              </td>
              <td>{amount(item.unitPrice, invoice.currency)}</td>
              <td>{amount(item.subtotal, invoice.currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="print-bottom">
        <div>
          <div>{label('Amount in words:', 'Словом:')}</div>
          <div className="print-shade print-words">
            {bg
              ? bulgarianAmountWords(invoice.total, invoice.currency)
              : amountWords(invoice.total, invoice.currency)}
          </div>
          {invoice.tax === 0 && (
            <>
              <div>
                {label('Reason for non-charge of VAT:', 'Основание за неначисляване на ДДС:')}
              </div>
              <div className="print-shade print-words">
                {label('Art. 113, para. 9 of the VAT Act', 'чл.113 ал.9 от ЗДДС')}
              </div>
            </>
          )}
          {invoice.notes && (
            <>
              <div>{label('Notes:', 'Бележки:')}</div>
              <div className="print-shade print-notes">{invoice.notes}</div>
            </>
          )}
          {invoice.paymentMethod && (
            <div className="print-payment">
              <div>
                {label('Payment Method:', 'Начин на плащане:')}
                <br />
                <strong className="print-shade">
                  {invoice.paymentMethod.type === 'cash'
                    ? label('cash', 'в брой')
                    : label('bank transfer', 'по банков път')}
                </strong>
              </div>
              {invoice.paymentMethod.type === 'bankTransfer' && (
                <div className="print-bank">
                  <strong>{label('Bank:', 'Банка:')}</strong>
                  <span>
                    {bg && invoice.paymentMethod.bankBg?.trim()
                      ? invoice.paymentMethod.bankBg
                      : invoice.paymentMethod.bank}
                  </span>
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
          <span>{label('VAT base:', 'Данъчна основа:')}</span>
          <strong>{amount(invoice.subtotal, invoice.currency)}</strong>
          {bg &&
            invoice.items.length > 0 &&
            invoice.items.every((item) => item.taxRate === invoice.items[0]?.taxRate) && (
              <>
                {' '}
                <span>Процент ДДС:</span>
                <strong>{invoice.items[0]?.taxRate} %</strong>
              </>
            )}
          <span>{label('VAT amount:', 'Начислен ДДС:')}</span>
          <strong>{amount(invoice.tax, invoice.currency)}</strong>
          <span>{label('Total due:', 'Сума за плащане:')}</span>
          <strong>{amount(invoice.total, invoice.currency)}</strong>
        </div>
      </div>
      <div className="print-signatures">
        <div>
          {label('Received by:', 'Получател:')} <strong>{translated(customer?.name)}</strong>
        </div>
        <div>
          {label('Issued by:', 'Съставил:')} <strong>{translated(company?.name)}</strong>
        </div>
      </div>
    </article>
  );
}
