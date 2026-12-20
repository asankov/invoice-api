import PrintInvoice from './PrintInvoice';
import { customerFor, money } from '../lib/format';
import type { Customer, Invoice, Settings } from '../lib/types';

function Party({
  label,
  name,
  address,
}: {
  label: string;
  name: string;
  address?: Customer['address'];
}) {
  return (
    <div className="detail-party">
      <small>{label}</small>
      <strong>{name}</strong>
      {address?.en && <div className="address">{address.en}</div>}
      {address?.bg && (
        <small className="address" lang="bg">
          {address.bg}
        </small>
      )}
    </div>
  );
}

export default function InvoiceDetail({
  invoice,
  customers,
  settings,
  printLanguage,
  originalOnly,
}: {
  invoice: Invoice;
  customers: Customer[];
  settings: Settings | null;
  printLanguage: 'en' | 'bg';
  originalOnly: boolean;
}) {
  const method = invoice.paymentMethod;
  const customer = customerFor(invoice, customers);
  const company =
    invoice.company ??
    (invoice.status === 'draft' && settings
      ? { name: settings.companyName, address: settings.companyAddress }
      : null);
  return (
    <>
      <PrintInvoice
        invoice={invoice}
        customers={customers}
        settings={settings}
        language={printLanguage}
      />
      {!originalOnly && (
        <PrintInvoice
          invoice={invoice}
          customers={customers}
          settings={settings}
          language={printLanguage}
          copy
        />
      )}
      <div className="detail-screen">
        <div className="detail-meta">
          <span>
            <span className="print-heading">Invoice </span>
            {invoice.invoiceNumber || 'Draft invoice'}
          </span>
          <span className={`status ${invoice.status}`}>{invoice.status}</span>
        </div>
        <div className="detail-parties">
          {company && <Party label="FROM" name={company.name.en} address={company.address} />}
          <Party
            label="BILL TO"
            name={customer?.name.en || invoice.customerId}
            address={customer?.address}
          />
        </div>
        <div className="table-container" style={{ minHeight: 0 }}>
          <table>
            <thead>
              <tr>
                <th>Description</th>
                <th>Qty</th>
                <th className="amount">Unit price</th>
                <th className="amount">Amount</th>
              </tr>
            </thead>
            <tbody>
              {invoice.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    {item.description.en}
                    <small lang="bg">{item.description.bg}</small>
                  </td>
                  <td>{item.quantity}</td>
                  <td className="amount">{money(item.unitPrice, invoice.currency)}</td>
                  <td className="amount">{money(item.total, invoice.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="invoice-total">
          <span>Total</span>
          <strong>{money(invoice.total, invoice.currency)}</strong>
        </div>
        {method && (
          <section className="payment-details">
            <h3 className="section-title">Payment method</h3>
            {method.type === 'cash' ? (
              'Cash'
            ) : (
              <>
                <strong>Bank transfer</strong>
                <div>Bank: {method.bank}</div>
                {method.bankBg && <div lang="bg">{method.bankBg}</div>}
                <div>IBAN: {method.iban}</div>
                <div>BIC/SWIFT: {method.bic}</div>
              </>
            )}
          </section>
        )}
      </div>
    </>
  );
}
