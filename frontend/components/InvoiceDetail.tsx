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
}: {
  invoice: Invoice;
  customers: Customer[];
  settings: Settings | null;
}) {
  const customer = customerFor(invoice, customers);
  const company =
    invoice.company ??
    (invoice.status === 'draft' && settings
      ? { name: settings.companyName, address: settings.companyAddress }
      : null);
  return (
    <>
      <div className="detail-meta">
        <span>{invoice.invoiceNumber || 'Draft invoice'}</span>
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
    </>
  );
}
