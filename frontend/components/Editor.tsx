import { useEffect, useRef, useState } from 'react';
import type { SubmitEvent } from 'react';
import { api } from '../lib/api';
import { errorMessage, totalFor } from '../lib/format';
import type { Customer, Invoice, Settings } from '../lib/types';
import { readAddress } from './AddressFields';
import CustomerFields from './CustomerFields';
import LanguageSwitch, { type Language } from './LanguageSwitch';
import InvoiceDetail from './InvoiceDetail';
import InvoiceFields, { emptyDraft } from './InvoiceFields';

export type EditorMode = 'invoice' | 'customer' | Invoice;
type Props = {
  initial: EditorMode;
  customers: Customer[];
  settings: Settings | null;
  onClose: () => void;
  onCustomer: (customer: Customer) => void;
  onInvoice: (invoice: Invoice) => void;
};
export default function Editor({
  initial,
  customers,
  settings,
  onClose,
  onCustomer,
  onInvoice,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState(initial);
  const [language, setLanguage] = useState<Language>('en');
  const [draft, setDraft] = useState(() =>
    emptyDraft(settings?.paymentMethods.defaultId ?? 'cash'),
  );
  const [returnToInvoice, setReturnToInvoice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const detail = typeof mode === 'object';
  const title = detail ? mode.id : mode === 'invoice' ? 'New invoice' : 'Add customer';
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  function close() {
    if (saving) {
      return;
    }
    if (returnToInvoice) {
      setReturnToInvoice(false);
      setMode('invoice');
      setError('');
    } else {
      onClose();
    }
  }
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || detail) {
      return;
    }
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? '').trim();
    setSaving(true);
    setError('');
    try {
      if (mode === 'customer') {
        const name = { en: value('name-en'), bg: value('name-bg') };
        if (!name.en) {
          setLanguage('en');
          throw new Error('Please enter the English name.');
        }
        const customer = await api.createCustomer({
          name,
          address: readAddress(fields),
          number: value('number') || null,
        });
        onCustomer(customer);
        if (returnToInvoice) {
          setDraft({ ...draft, customerId: customer.id });
          setMode('invoice');
          setReturnToInvoice(false);
        } else {
          onClose();
        }
      } else {
        const body = {
          ...draft,
          items: draft.items.map((item) => ({
            ...item,
            description: { en: item.description.en.trim(), bg: item.description.bg.trim() },
          })),
        };
        if (
          !body.customerId ||
          body.items.some(
            (item) =>
              !item.description.en ||
              !Number.isFinite(item.quantity) ||
              item.quantity <= 0 ||
              !Number.isFinite(item.unitPrice) ||
              item.unitPrice < 0,
          )
        ) {
          setLanguage('en');
          throw new Error(
            'Complete every item with an English description, a positive quantity, and a valid price.',
          );
        }
        const total = totalFor(body.items);
        if (!Number.isFinite(total) || total > 10_000_000_000) {
          throw new Error('The invoice total is too large.');
        }
        onInvoice(await api.createInvoice(body));
        onClose();
      }
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }
  return (
    <dialog
      className={detail ? 'invoice-detail' : undefined}
      ref={dialog}
      aria-labelledby="dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
    >
      <form id="editor-form" onSubmit={submit}>
        <div className="dialog-heading">
          <div>
            <h2 id="dialog-title">{title}</h2>
          </div>
          <button
            className="icon-button"
            type="button"
            onClick={close}
            disabled={saving}
            aria-label="Close dialog"
          >
            ×
          </button>
        </div>
        <fieldset className="form-fields" disabled={saving}>
          {!detail && <LanguageSwitch language={language} onChange={setLanguage} />}
          {detail ? (
            <InvoiceDetail invoice={mode} customers={customers} settings={settings} />
          ) : mode === 'customer' ? (
            <CustomerFields language={language} />
          ) : (
            <InvoiceFields
              language={language}
              draft={draft}
              customers={customers}
              settings={settings}
              onChange={setDraft}
              onCustomer={() => {
                setReturnToInvoice(true);
                setMode('customer');
                setLanguage('en');
                setError('');
              }}
            />
          )}
        </fieldset>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-footer">
          <button className="button" type="button" onClick={close} disabled={saving}>
            {detail ? 'Close' : returnToInvoice ? 'Back to invoice' : 'Cancel'}
          </button>
          {detail && (
            <button className="button primary" type="button" onClick={() => window.print()}>
              Print invoice
            </button>
          )}
          {!detail && (
            <button className="button primary" disabled={saving}>
              {saving ? 'Creating…' : mode === 'invoice' ? 'Create invoice' : 'Add customer'}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
