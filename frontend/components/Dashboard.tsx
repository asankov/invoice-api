import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Customer, Invoice, Page, Settings } from '../lib/types';
import Editor from './Editor';
import type { EditorMode } from './Editor';
import InvoiceSummary from './InvoiceSummary';
import Records from './Records';
import SettingsForm from './SettingsForm';
type Workspace = { invoices: Invoice[]; customers: Customer[]; settings: Settings | null };
const titles = { invoices: 'Invoices', customers: 'Customers', settings: 'Company settings' };
function currentPage(): Page {
  return location.hash === '#customers'
    ? 'customers'
    : location.hash === '#settings'
      ? 'settings'
      : 'invoices';
}
export default function Dashboard() {
  const [page, setPage] = useState<Page>('invoices');
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [error, setError] = useState(false);
  const [editor, setEditor] = useState<EditorMode | null>(null);
  const [toast, setToast] = useState('');
  const load = useCallback(async () => {
    setError(false);
    try {
      const [invoices, customers, settings] = await Promise.all([
        api.invoices(),
        api.customers(),
        api.settings(),
      ]);
      setWorkspace({ invoices, customers, settings });
    } catch {
      setError(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    const navigate = () => setPage(currentPage());
    navigate();
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  useEffect(() => {
    document.title = `Ledger — ${titles[page]}`;
  }, [page]);
  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(''), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  const settings = workspace?.settings ?? null;
  return (
    <>
      <header className="site-header">
        <a className="brand" href="#invoices" aria-label="Ledger home">
          ledger.
        </a>
        <nav aria-label="Main navigation">
          {(['invoices', 'customers', 'settings'] as const).map((name) => (
            <a key={name} href={`#${name}`} aria-current={page === name ? 'page' : undefined}>
              {name === 'settings' ? 'Settings' : titles[name]}
            </a>
          ))}
        </nav>
        <span className="company">{settings?.companyName.en}</span>
      </header>
      <main>
        <div className="page-heading">
          <h1>{titles[page]}</h1>
          {workspace &&
            page !== 'settings' &&
            (page === 'invoices' && !settings ? (
              <a className="button primary" href="#settings">
                Set up company
              </a>
            ) : (
              <button
                className="button primary"
                onClick={() => setEditor(page === 'invoices' ? 'invoice' : 'customer')}
              >
                {page === 'invoices' ? 'New invoice' : 'Add customer'}
              </button>
            ))}
        </div>
        {error ? (
          <div className="error-banner" role="alert">
            Your workspace could not be loaded. Check the API connection and try again.{' '}
            <button className="button" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : !workspace ? (
          <div className="empty-state" role="status">
            Loading your workspace…
          </div>
        ) : (
          <>
            {page === 'settings' ? (
              <>
                <SettingsForm
                  settings={settings}
                  onSave={(settings) => {
                    setWorkspace({ ...workspace, settings });
                    setToast('Company settings saved.');
                  }}
                />
                <a className="docs" href="/docs" target="_blank" rel="noopener">
                  API documentation ↗
                </a>
              </>
            ) : page === 'invoices' && !settings && !workspace.invoices.length ? (
              <div className="empty-state">Set up your company to create invoices.</div>
            ) : (
              <>
                {page === 'invoices' && <InvoiceSummary invoices={workspace.invoices} />}
                <Records
                  key={page + workspace.invoices.length}
                  page={page}
                  invoices={workspace.invoices}
                  customers={workspace.customers}
                  onOpen={setEditor}
                />
              </>
            )}
          </>
        )}
      </main>
      {editor && workspace && (
        <Editor
          initial={editor}
          customers={workspace.customers}
          settings={settings}
          onClose={() => setEditor(null)}
          onCustomer={(customer) => {
            setWorkspace(
              (current) =>
                current && {
                  ...current,
                  customers:
                    typeof editor === 'object' && 'name' in editor
                      ? current.customers.map((c) => (c.id === customer.id ? customer : c))
                      : [...current.customers, customer],
                },
            );
            setToast(
              typeof editor === 'object' && 'name' in editor
                ? 'Customer updated.'
                : 'Customer added.',
            );
          }}
          onDelete={(id) => {
            setWorkspace(
              (current) =>
                current && {
                  ...current,
                  invoices: current.invoices.filter((invoice) => invoice.id !== id),
                },
            );
            setToast('Invoice deleted.');
          }}
          onInvoice={(invoice) => {
            setWorkspace(
              (current) =>
                current && {
                  ...current,
                  invoices:
                    editor === 'invoice'
                      ? [invoice, ...current.invoices]
                      : current.invoices.map((i) => (i.id === invoice.id ? invoice : i)),
                  settings:
                    current.settings && invoice.invoiceNumber
                      ? {
                          ...current.settings,
                          nextInvoiceNumber: Math.max(
                            current.settings.nextInvoiceNumber,
                            Number(invoice.invoiceNumber) + 1,
                          ),
                        }
                      : current.settings,
                },
            );
            setToast(
              editor === 'invoice'
                ? 'Draft invoice created.'
                : invoice.status === 'draft'
                  ? 'Draft invoice updated.'
                  : 'Invoice issued.',
            );
          }}
        />
      )}
      {toast && (
        <div id="toast" role="status">
          {toast}
        </div>
      )}
    </>
  );
}
