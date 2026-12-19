import { useState } from 'react';
import { customerName, money } from '../lib/format';
import type { Customer, Invoice } from '../lib/types';

type Props = {
  page: 'invoices' | 'customers';
  invoices: Invoice[];
  customers: Customer[];
  onOpen: (record: Invoice | Customer) => void;
};
export default function Records({ page, invoices, customers, onOpen }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const invoicesPage = page === 'invoices';
  const search = query.trim().toLowerCase();
  const shownInvoices = invoices.filter(
    (invoice) =>
      (filter === 'all' || invoice.status === filter) &&
      `${invoice.id} ${invoice.invoiceNumber ?? ''} ${customerName(invoice, customers)} ${invoice.status} ${invoice.items.map((item) => `${item.description.en} ${item.description.bg}`).join(' ')}`
        .toLowerCase()
        .includes(search),
  );
  const shownCustomers = customers.filter((customer) =>
    `${customer.name.en} ${customer.name.bg} ${customer.address?.en ?? ''} ${customer.address?.bg ?? ''} ${customer.number ?? ''}`
      .toLowerCase()
      .includes(search),
  );
  const count = invoicesPage ? shownInvoices.length : shownCustomers.length;
  const total = invoicesPage ? invoices.length : customers.length;
  if (!total) {
    return <div className="empty-state">No {page} yet.</div>;
  }
  return (
    <section className="records" aria-label="Records">
      <div className="table-toolbar">
        {invoicesPage && (
          <div className="tabs" role="group" aria-label="Filter invoices">
            {['all', 'draft', 'issued', 'paid'].map((status) => (
              <button
                key={status}
                className={filter === status ? 'active' : ''}
                aria-pressed={filter === status}
                onClick={() => setFilter(status)}
              >
                {status[0]?.toUpperCase() + status.slice(1)}
              </button>
            ))}
          </div>
        )}
        <label className="search">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m16 16 4.5 4.5" />
          </svg>
          <input
            type="search"
            placeholder={`Search ${page}…`}
            aria-label={`Search ${page}`}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      <div className="table-container" aria-live="polite">
        {!count ? (
          <div className="empty-state">
            {search ? 'No matches found.' : `No ${filter} invoices.`}
          </div>
        ) : invoicesPage ? (
          <table className="invoices">
            <thead>
              <tr>
                <th scope="col">Invoice</th>
                <th scope="col">Customer</th>
                <th scope="col">Status</th>
                <th scope="col">Items</th>
                <th scope="col" className="amount">
                  Amount
                </th>
              </tr>
            </thead>
            <tbody>
              {shownInvoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td>
                    <button className="text-button" onClick={() => onOpen(invoice)}>
                      {invoice.invoiceNumber ||
                        (invoice.status === 'draft' ? 'Draft invoice' : invoice.id)}
                    </button>
                  </td>
                  <td>{customerName(invoice, customers)}</td>
                  <td>
                    <span className={`status ${invoice.status}`}>{invoice.status}</span>
                  </td>
                  <td>
                    {invoice.items.length} {invoice.items.length === 1 ? 'item' : 'items'}
                  </td>
                  <td className="amount">
                    <strong>{money(invoice.total, invoice.currency)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">Customer</th>
                <th scope="col">Address</th>
                <th scope="col">Contact number</th>
              </tr>
            </thead>
            <tbody>
              {shownCustomers.map((customer) => (
                <tr key={customer.id}>
                  <td>
                    <button className="text-button" onClick={() => onOpen(customer)}>
                      {customer.name.en}
                    </button>
                    <small lang="bg">{customer.name.bg}</small>
                  </td>
                  <td className="address">
                    {customer.address?.en || '—'}
                    <small lang="bg">{customer.address?.bg}</small>
                  </td>
                  <td>{customer.number || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {count < total && (
        <div className="table-footer">
          {count} of {total} {page}
        </div>
      )}
    </section>
  );
}
