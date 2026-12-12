import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Customer, Invoice, Page, Settings } from '../lib/types';
import Editor from './Editor';
import type { EditorMode } from './Editor';
import InvoiceSummary from './InvoiceSummary';
import Records from './Records';
import SettingsForm from './SettingsForm';
import Sidebar from './Sidebar';

type Workspace = { invoices: Invoice[]; customers: Customer[]; settings: Settings | null };
const pages = {
  invoices: {
    title: 'Invoices',
    description: 'Your work, accounted for. Every invoice in one place.',
  },
  customers: { title: 'Customers', description: 'Good business starts with good relationships.' },
  settings: {
    title: 'Company settings',
    description: 'The details behind every invoice. Set up your company here.',
  },
};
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
    document.title = `Ledger — ${pages[page].title}`;
  }, [page]);
  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(''), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  function create() {
    if (page === 'invoices' && !workspace?.settings) {
      location.hash = '#settings';
      setToast('Set up your company before creating an invoice.');
    } else {
      setEditor(page === 'invoices' ? 'invoice' : 'customer');
    }
  }
  const settings = workspace?.settings ?? null;
  return (
    <>
      <Sidebar page={page} settings={settings} invoiceCount={workspace?.invoices.length ?? 0} />
      <div className="main-shell">
        <header className="topbar">
          <span>
            Workspace <span className="crumb-divider">/</span> <strong>{pages[page].title}</strong>
          </span>
          <a className="preview-badge" href="#settings">
            Company settings
          </a>
        </header>
        <main id="main">
          <section className="page-heading">
            <div>
              <p className="eyebrow">KEEP BUSINESS MOVING</p>
              <h1>{pages[page].title}</h1>
              <p>{pages[page].description}</p>
            </div>
            {page !== 'settings' && (
              <button className="button primary" disabled={!workspace} onClick={create}>
                <span className="plus">+</span>{' '}
                {page === 'invoices' ? 'New invoice' : 'Add customer'}
              </button>
            )}
          </section>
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
              {!settings && page !== 'settings' && (
                <div className="setup-notice">
                  <div>
                    <strong>Make it your business.</strong>
                    <p>
                      Add your company details to start creating invoices. You can add customers
                      now.
                    </p>
                  </div>
                  <a className="button primary" href="#settings">
                    Set up company
                  </a>
                </div>
              )}
              {page === 'settings' ? (
                <SettingsForm
                  settings={settings}
                  onSave={(settings) => {
                    setWorkspace({ ...workspace, settings });
                    setToast('Company settings saved. You can now create invoices.');
                  }}
                />
              ) : (
                <>
                  {page === 'invoices' && (
                    <InvoiceSummary
                      invoices={workspace.invoices}
                      currency={settings?.currency ?? 'EUR'}
                    />
                  )}
                  <Records
                    key={page + workspace.invoices.length}
                    page={page}
                    invoices={workspace.invoices}
                    customers={workspace.customers}
                    onCreate={create}
                    onInvoice={setEditor}
                  />
                </>
              )}
            </>
          )}
          <footer className="page-footer">
            <span>Made for the business of doing business.</span>
            <span>ledger.</span>
          </footer>
        </main>
      </div>
      {editor && workspace && (
        <Editor
          initial={editor}
          customers={workspace.customers}
          currency={settings?.currency ?? 'EUR'}
          onClose={() => setEditor(null)}
          onCustomer={(customer) => {
            setWorkspace(
              (current) => current && { ...current, customers: [...current.customers, customer] },
            );
            setToast('Customer added.');
          }}
          onInvoice={(invoice) => {
            setWorkspace(
              (current) =>
                current && {
                  ...current,
                  invoices: [invoice, ...current.invoices],
                  settings:
                    current.settings && invoice.invoiceNumber
                      ? {
                          ...current.settings,
                          nextInvoiceNumber: Number(invoice.invoiceNumber) + 1,
                        }
                      : current.settings,
                },
            );
            setToast('Draft invoice created.');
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
