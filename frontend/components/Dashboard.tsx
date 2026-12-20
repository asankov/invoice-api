import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { Customer, Invoice, Page, Product, Settings } from '../lib/types';
import Editor from './Editor';
import type { EditorMode, InvoiceAction } from './Editor';
import InvoiceSummary from './InvoiceSummary';
import { ProductTable, ProductDialog } from './Products';
import Records from './Records';
import StatusDialog from './StatusDialog';
import SettingsForm from './SettingsForm';
type Workspace = {
  products: Product[];
  invoices: Invoice[];
  customers: Customer[];
  settings: Settings | null;
};
const titles = {
  products: 'Products',
  invoices: 'Invoices',
  customers: 'Customers',
  settings: 'Company settings',
};
function currentPage(): Page {
  if (location.hash === '#products') {
    return 'products';
  }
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
  const [invoiceAction, setInvoiceAction] = useState<InvoiceAction | undefined>();
  const [editingProduct, setEditingProduct] = useState<Product | 'new' | null>(null);
  const [toast, setToast] = useState('');
  const [statusChange, setStatusChange] = useState<{
    invoice: Invoice;
    target: Invoice['status'];
  } | null>(null);
  const load = useCallback(async () => {
    setError(false);
    try {
      const [invoices, customers, settings, products] = await Promise.all([
        api.invoices(),
        api.customers(),
        api.settings(),
        api.products(),
      ]);
      setWorkspace({ invoices, customers, settings, products });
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
          {(['invoices', 'customers', 'products', 'settings'] as const).map((name) => (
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
                onClick={() =>
                  page === 'products'
                    ? setEditingProduct('new')
                    : setEditor(page === 'invoices' ? 'invoice' : 'customer')
                }
              >
                {page === 'invoices'
                  ? 'New invoice'
                  : page === 'products'
                    ? 'Add product'
                    : 'Add customer'}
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
            {page === 'products' ? (
              <ProductTable products={workspace.products} onEdit={setEditingProduct} />
            ) : page === 'settings' ? (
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
                  onOpen={(record) => {
                    setInvoiceAction(undefined);
                    setEditor(record);
                  }}
                  onStatusChange={(invoice, target) => setStatusChange({ invoice, target })}
                  onAction={(invoice, action) => {
                    setInvoiceAction(action);
                    setEditor(invoice);
                  }}
                />
              </>
            )}
          </>
        )}
      </main>
      {statusChange && (
        <StatusDialog
          invoice={statusChange.invoice}
          target={statusChange.target}
          onClose={() => setStatusChange(null)}
          onSaved={(invoice) => {
            setWorkspace(
              (current) =>
                current && {
                  ...current,
                  invoices: current.invoices.map((item) =>
                    item.id === invoice.id ? invoice : item,
                  ),
                },
            );
            setToast('Invoice status updated.');
          }}
        />
      )}
      {editingProduct && (
        <ProductDialog
          product={editingProduct === 'new' ? undefined : editingProduct}
          onClose={() => setEditingProduct(null)}
          onSave={(product) => {
            setWorkspace(
              (current) =>
                current && {
                  ...current,
                  products: [product, ...current.products.filter((p) => p.id !== product.id)],
                },
            );
            setEditingProduct(null);
            setToast('Product saved.');
          }}
        />
      )}
      {editor && workspace && (
        <Editor
          initial={editor}
          initialAction={invoiceAction}
          products={workspace.products}
          customers={workspace.customers}
          settings={settings}
          onClose={() => {
            setEditor(null);
            setInvoiceAction(undefined);
          }}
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
