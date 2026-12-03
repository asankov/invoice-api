import { customerFor, customerName, money } from '../lib/format';
import type { Customer, Invoice } from '../lib/types';

export default function InvoiceDetail({
  invoice,
  customers,
}: {
  invoice: Invoice;
  customers: Customer[];
}) {
  const customer = customerFor(invoice, customers);
  return (
    <>
      <div className="detail-meta">
        <span>{invoice.invoiceNumber || 'Draft invoice'}</span>
        <span className={`status ${invoice.status}`}>{invoice.status}</span>
      </div>
      <div className="detail-customer">
        <small>BILL TO</small>
        <strong>{customerName(invoice, customers)}</strong>
        <br />
        {customer?.address?.en}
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
    </>
  );
}
