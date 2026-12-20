import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';
import { errorMessage, money } from '../lib/format';
import type { Invoice } from '../lib/types';

type Props = {
  invoice: Invoice;
  target: Invoice['status'];
  onClose: () => void;
  onSaved: (invoice: Invoice) => void;
};

export default function StatusDialog({ invoice, target, onClose, onSaved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function confirm() {
    setSaving(true);
    setError('');
    try {
      onSaved(await api.changeInvoiceStatus(invoice.id, target, invoice.revision));
      onClose();
    } catch (error) {
      setError(errorMessage(error));
      setSaving(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="status-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) {
          onClose();
        }
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void confirm();
        }}
      >
        <div className="dialog-heading">
          <h2 id="status-dialog-title">Change invoice status</h2>
        </div>
        <p>
          Change invoice {invoice.invoiceNumber || invoice.id} from {invoice.status.toUpperCase()}{' '}
          to {target.toUpperCase()}?
        </p>
        {target === 'paid' && invoice.outstandingTotal > 0 && (
          <p>This records a payment of {money(invoice.outstandingTotal, invoice.currency)}.</p>
        )}
        {target === 'draft' && <p>The invoice will become editable again.</p>}
        {invoice.paidTotal > 0 &&
          (target === 'draft' || (invoice.status === 'paid' && target === 'issued')) && (
            <p>
              This will permanently remove the recorded payments totaling{' '}
              {money(invoice.paidTotal, invoice.currency)}.
            </p>
          )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-footer">
          <button type="button" className="button" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="button primary" disabled={saving}>
            {saving ? 'Saving…' : 'Confirm change'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
