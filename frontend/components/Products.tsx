import { useEffect, useRef, useState, type SubmitEvent } from 'react';
import { api } from '../lib/api';
import { errorMessage, money } from '../lib/format';
import type { Product } from '../lib/types';
import Field from './Field';

export function ProductTable({
  products,
  onEdit,
}: {
  products: Product[];
  onEdit: (product: Product) => void;
}) {
  if (!products.length) {
    return <div className="empty-state">No products yet.</div>;
  }
  return (
    <div className="records table-container">
      <table>
        <thead>
          <tr>
            <th>Product</th>
            <th>EUR</th>
            <th>USD</th>
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr key={product.id}>
              <td>
                <button className="text-button" onClick={() => onEdit(product)}>
                  {product.name.en}
                </button>
                <small lang="bg">{product.name.bg}</small>
              </td>
              {(['EUR', 'USD'] as const).map((currency) => {
                const entry = product.prices.find((p) => p.currency === currency);
                return <td key={currency}>{entry ? money(entry.price, currency) : '—'}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ProductDialog({
  product,
  onClose,
  onSave,
}: {
  product: Product | undefined;
  onClose: () => void;
  onSave: (product: Product) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const en = String(data.get('en')).trim();
    const prices = (['EUR', 'USD'] as const).flatMap((currency) => {
      const value = data.get(currency);
      return value ? [{ currency, price: Number(value) }] : [];
    });
    if (!en || !prices.length) {
      setError('Enter an English name and at least one price.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      onSave(
        await api.saveProduct(
          { name: { en, bg: String(data.get('bg')).trim() || null }, prices },
          product?.id,
        ),
      );
    } catch (error) {
      setError(errorMessage(error));
      setSaving(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="product-heading"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) {
          onClose();
        }
      }}
    >
      <form onSubmit={submit}>
        <div className="dialog-heading">
          <h2 id="product-heading">{product ? 'Edit product' : 'Add product'}</h2>
        </div>
        <fieldset className="form-fields" disabled={saving}>
          <Field label="Name · English" name="en" defaultValue={product?.name.en} />
          <Field
            label="Name · Bulgarian"
            name="bg"
            lang="bg"
            required={false}
            defaultValue={product?.name.bg ?? ''}
          />
          <p className="form-note">Enter a price in at least one currency.</p>
          <div className="field-grid">
            {(['EUR', 'USD'] as const).map((currency) => (
              <Field
                key={currency}
                label={`Price · ${currency}`}
                name={currency}
                type="number"
                step=".01"
                min="0"
                max="10000000000"
                required={false}
                defaultValue={product?.prices.find((p) => p.currency === currency)?.price}
              />
            ))}
          </div>
        </fieldset>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-footer">
          <button type="button" className="button" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button className="button primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save product'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
