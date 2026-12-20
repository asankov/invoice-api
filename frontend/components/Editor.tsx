import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { SubmitEvent } from 'react';
import { api } from '../lib/api';
import { errorMessage, totalFor } from '../lib/format';
import { printInvoice } from '../lib/print';
import type { Customer, Invoice, InvoiceDraft, Product, Settings } from '../lib/types';
import { readAddress } from './AddressFields';
import CustomerFields from './CustomerFields';
import InvoiceDetail from './InvoiceDetail';
import InvoiceFields, { emptyDraft, today } from './InvoiceFields';

export type InvoiceAction = 'issue' | 'print' | 'print-bg' | 'print-original' | 'delete';
export type EditorMode = 'invoice' | 'customer' | Invoice | Customer;
type Props = {
  initial: EditorMode;
  initialAction?: InvoiceAction | undefined;
  customers: Customer[];
  products: Product[];
  settings: Settings | null;
  onClose: () => void;
  onCustomer: (customer: Customer) => void;
  onDelete: (id: string) => void;
  onInvoice: (invoice: Invoice) => void;
};
export default function Editor({
  initial,
  initialAction,
  products,
  customers,
  settings,
  onClose,
  onCustomer,
  onDelete,
  onInvoice,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const invoice = typeof initial === 'object' && 'status' in initial ? initial : undefined;
  const customer = typeof initial === 'object' && 'name' in initial ? initial : undefined;
  const [mode, setMode] = useState<'customer' | 'invoice' | 'detail' | 'issue' | 'delete'>(
    invoice
      ? initialAction === 'issue' || initialAction === 'delete'
        ? initialAction
        : 'detail'
      : customer || initial === 'customer'
        ? 'customer'
        : 'invoice',
  );
  const method = invoice?.paymentMethod;
  const [initialDraft] = useState<InvoiceDraft>(() =>
    invoice
      ? {
          customerId: invoice.customerId,
          issueDate: invoice.issueDate ?? today(),
          paymentMethodId:
            method?.type === 'cash'
              ? 'cash'
              : (settings?.paymentMethods.bankTransfers.find(
                  (bank) =>
                    method?.type === 'bankTransfer' &&
                    bank.id === method.id &&
                    bank.bank === method.bank &&
                    bank.bankBg === method.bankBg &&
                    bank.iban === method.iban &&
                    bank.bic === method.bic,
                )?.id ?? ''),
          items: invoice.items.map(({ description, quantity, unitPrice, taxRate, productId }) => ({
            description: { en: description.en, bg: description.bg ?? '' },
            quantity,
            unitPrice,
            taxRate,
            ...(productId ? { productId } : {}),
          })),
        }
      : emptyDraft(settings?.paymentMethods.defaultId ?? 'cash'),
  );
  const [draft, setDraft] = useState(initialDraft);
  const [printLanguage, setPrintLanguage] = useState<'en' | 'bg'>(
    initialAction === 'print-bg' ? 'bg' : 'en',
  );
  const [originalOnly, setOriginalOnly] = useState(initialAction === 'print-original');
  const [returnToInvoice, setReturnToInvoice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const confirming = mode === 'issue' || mode === 'delete';
  const detail = mode === 'detail' || confirming;
  const editing = mode === 'invoice' ? invoice : customer;
  const title = detail
    ? invoice?.id
    : mode === 'invoice'
      ? invoice
        ? 'Edit draft'
        : 'New invoice'
      : customer
        ? 'Edit customer'
        : 'Add customer';
  useEffect(() => {
    dialog.current?.showModal();
    if (
      initialAction === 'print' ||
      initialAction === 'print-bg' ||
      initialAction === 'print-original'
    ) {
      if (invoice) {
        printInvoice(
          invoice,
          initialAction === 'print-bg' ? 'bg' : 'en',
          initialAction === 'print-original',
        );
      }
    }
  }, [initialAction, invoice]);
  function print(language: 'en' | 'bg', single = false) {
    flushSync(() => {
      setPrintLanguage(language);
      setOriginalOnly(single);
    });
    if (invoice) {
      printInvoice(invoice, language, single);
    }
  }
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
  async function confirmAction() {
    if (!invoice || !confirming || saving) {
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (mode === 'delete') {
        await api.deleteInvoice(invoice.id);
        onDelete(invoice.id);
      } else {
        onInvoice(await api.issueInvoice(invoice.id));
      }
      onClose();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setSaving(false);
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
          throw new Error('Please enter the English name.');
        }
        const input = {
          name,
          address: readAddress(fields),
          number: value('number') || null,
        };
        const saved = customer
          ? await api.editCustomer(customer.id, input)
          : await api.createCustomer(input);
        onCustomer(saved);
        if (returnToInvoice) {
          setDraft({ ...draft, customerId: saved.id });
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
          throw new Error(
            'Complete every item with an English description, a positive quantity, and a valid price.',
          );
        }
        const total = totalFor(body.items);
        if (!Number.isFinite(total) || total > 10_000_000_000) {
          throw new Error('The invoice total is too large.');
        }
        const request = body.items.some((item) => item.productId)
          ? {
              customerId: body.customerId,
              issueDate: body.issueDate,
              paymentMethodId: body.paymentMethodId,
              currency:
                draft.currency ??
                (settings?.currency === 'USD' ? ('USD' as const) : ('EUR' as const)),
              products: body.items.map((item) =>
                item.productId
                  ? { productId: item.productId, price: item.unitPrice, quantity: item.quantity }
                  : { name: item.description, price: item.unitPrice, quantity: item.quantity },
              ),
            }
          : body;
        onInvoice(
          invoice
            ? await api.editInvoice(invoice.id, {
                customerId: body.customerId,
                issueDate: body.issueDate,
                ...(body.paymentMethodId !== initialDraft.paymentMethodId && {
                  paymentMethodId: body.paymentMethodId,
                }),
                ...(draft.items !== initialDraft.items && {
                  items: body.items,
                  currency:
                    body.currency ??
                    (invoice.currency === 'EUR' || invoice.currency === 'USD'
                      ? invoice.currency
                      : undefined),
                }),
              })
            : await api.createInvoice(request),
        );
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
          {detail && invoice ? (
            <InvoiceDetail
              invoice={invoice}
              customers={customers}
              settings={settings}
              printLanguage={printLanguage}
              originalOnly={originalOnly}
            />
          ) : mode === 'customer' ? (
            <CustomerFields customer={customer} />
          ) : (
            <InvoiceFields
              invoiceCurrency={invoice?.currency}
              draft={draft}
              products={products}
              customers={customers}
              settings={settings}
              onChange={setDraft}
              onCustomer={() => {
                setReturnToInvoice(true);
                setMode('customer');
                setError('');
              }}
            />
          )}
        </fieldset>
        {mode === 'delete' && (
          <p role="status">
            Permanently delete invoice {invoice?.invoiceNumber || invoice?.id} and its line items?
          </p>
        )}
        {mode === 'issue' && (
          <p role="status">Once issued, this invoice can no longer be edited.</p>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-footer">
          {confirming ? (
            <>
              <button
                type="button"
                className="button"
                disabled={saving}
                onClick={() => {
                  setMode('detail');
                  setError('');
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="button primary"
                disabled={saving}
                onClick={confirmAction}
              >
                {mode === 'delete'
                  ? saving
                    ? 'Deleting…'
                    : 'Confirm deletion'
                  : saving
                    ? 'Issuing…'
                    : 'Confirm issue'}
              </button>
            </>
          ) : (
            <>
              <button className="button" type="button" onClick={close} disabled={saving}>
                {detail ? 'Close' : returnToInvoice ? 'Back to invoice' : 'Cancel'}
              </button>
              {detail && (
                <>
                  <button className="button" type="button" onClick={() => print('en')}>
                    Print / save PDF
                  </button>
                  <button className="button" type="button" onClick={() => print('bg')}>
                    Print / save PDF · BG
                  </button>
                  <button className="button" type="button" onClick={() => print('en', true)}>
                    Print / save PDF · EN original only
                  </button>
                  {invoice?.paidTotal === 0 && (
                    <button className="button" type="button" onClick={() => setMode('delete')}>
                      Delete invoice
                    </button>
                  )}
                  {invoice?.status === 'draft' && (
                    <>
                      <button type="button" className="button" onClick={() => setMode('invoice')}>
                        Edit draft
                      </button>
                      <button
                        type="button"
                        className="button primary"
                        onClick={() => setMode('issue')}
                      >
                        Issue invoice
                      </button>
                    </>
                  )}
                </>
              )}
            </>
          )}
          {!detail && (
            <button className="button primary" disabled={saving}>
              {saving
                ? 'Saving…'
                : editing
                  ? 'Save changes'
                  : mode === 'invoice'
                    ? 'Create invoice'
                    : 'Add customer'}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}
