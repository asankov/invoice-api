import { useState } from 'react';
import { customerName, money } from '../lib/format';
import StatusMenu from './StatusMenu';
import type { Customer, Invoice } from '../lib/types';

type Props = {
  page: 'invoices' | 'customers';
  invoices: Invoice[];
  customers: Customer[];
  onOpen: (record: Invoice | Customer) => void;
  onAction: (
    invoice: Invoice,
    action: 'issue' | 'print' | 'print-bg' | 'print-original' | 'delete',
  ) => void;
  onStatusChange: (invoice: Invoice, status: Invoice['status']) => void;
};
export default function Records({
  page,
  invoices,
  customers,
  onOpen,
  onAction,
  onStatusChange,
}: Props) {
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
                <th scope="col" className="row-actions-heading">
                  Actions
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
                    <StatusMenu invoice={invoice} onChange={onStatusChange} />
                  </td>
                  <td>
                    {invoice.items.length} {invoice.items.length === 1 ? 'item' : 'items'}
                  </td>
                  <td className="amount">
                    <strong>{money(invoice.total, invoice.currency)}</strong>
                  </td>
                  <td className="row-actions-cell">
                    <div className="row-actions">
                      {invoice.status === 'draft' ? (
                        <button
                          type="button"
                          className="row-action issue-action"
                          aria-label={`Issue invoice ${invoice.invoiceNumber || invoice.id}`}
                          title="Issue invoice"
                          onClick={() => onAction(invoice, 'issue')}
                        >
                          <svg viewBox="0 0 24 24" aria-hidden="true">
                            <path d="m5 12 4 4L19 6" />
                          </svg>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="row-action print-action"
                            aria-label={`Print invoice ${invoice.invoiceNumber || invoice.id}`}
                            title="Print invoice"
                            onClick={() => onAction(invoice, 'print')}
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7zM17 11h.01" />
                            </svg>
                          </button>
                          <button
                            type="button"
                            className="row-action print-action print-bg-action"
                            aria-label={`Print original invoice ${invoice.invoiceNumber || invoice.id} in English`}
                            title="Print English original only"
                            onClick={() => onAction(invoice, 'print-original')}
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7zM17 11h.01" />
                            </svg>
                            1
                          </button>
                          <button
                            type="button"
                            className="row-action print-action print-bg-action"
                            aria-label={`Print invoice ${invoice.invoiceNumber || invoice.id} in Bulgarian`}
                            title="Print invoice in Bulgarian"
                            onClick={() => onAction(invoice, 'print-bg')}
                          >
                            <svg viewBox="0 0 24 24" aria-hidden="true">
                              <path d="M7 8V3h10v5M7 17H4V9h16v8h-3M7 14h10v7H7zM17 11h.01" />
                            </svg>
                            BG
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        className="row-action delete-action"
                        aria-label={`Delete invoice ${invoice.invoiceNumber || invoice.id}`}
                        title={
                          invoice.paidTotal > 0
                            ? 'Invoices with recorded payments cannot be deleted'
                            : 'Delete invoice'
                        }
                        disabled={invoice.paidTotal > 0}
                        onClick={() => onAction(invoice, 'delete')}
                      >
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M4 7h16M9 7V4h6v3m-9 0 1 13h10l1-13M10 11v5m4-5v5" />
                        </svg>
                      </button>
                    </div>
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
