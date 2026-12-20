import { useId, useState } from 'react';
import { money, totalFor } from '../lib/format';
import type { Customer, InvoiceDraft, Product } from '../lib/types';
import { MethodSelect } from './PaymentMethods';
import type { Settings } from '../lib/types';
import Field from './Field';
import type { Language } from './LanguageSwitch';

const addCustomerOption = 'add-customer';
const emptyItem = () => ({ description: { en: '', bg: '' }, quantity: 1, unitPrice: NaN });
export const emptyDraft = (paymentMethodId: string): InvoiceDraft => ({
  paymentMethodId,
  customerId: '',
  items: [emptyItem()],
});

type Props = {
  invoiceCurrency: string | undefined;
  language: Language;
  draft: InvoiceDraft;
  customers: Customer[];
  products: Product[];
  settings: Settings | null;
  onChange: (draft: InvoiceDraft) => void;
  onCustomer: () => void;
};
export default function InvoiceFields({
  invoiceCurrency,
  language,
  draft,
  customers,
  products,
  settings,
  onChange,
  onCustomer,
}: Props) {
  const currency = draft.currency ?? invoiceCurrency ?? settings?.currency ?? 'EUR';
  const selectedProducts = products.filter((product) =>
    draft.items.some((item) => item.productId === product.id),
  );
  const priceIn = (product: Product, currency: string) =>
    product.prices.find((price) => price.currency === currency)?.price;
  const prefix = useId();
  const [keys, setKeys] = useState(() => draft.items.map((_, index) => index));
  function update(index: number, patch: Partial<InvoiceDraft['items'][number]>) {
    onChange({
      ...draft,
      items: draft.items.map((item, position) =>
        position === index ? { ...item, ...patch } : item,
      ),
    });
  }
  return (
    <>
      <label className="field">
        Customer
        <select
          name="customerId"
          required
          value={draft.customerId}
          onChange={(event) => {
            const customerId = event.currentTarget.value;
            if (customerId === addCustomerOption) {
              onCustomer();
              return;
            }
            onChange({ ...draft, customerId });
          }}
        >
          <option value="" disabled hidden>
            Choose a customer
          </option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {customer.name.en}
            </option>
          ))}
          <option value={addCustomerOption}>+ Add a new customer</option>
        </select>
      </label>
      <MethodSelect
        label="Payment method"
        bankTransfers={settings?.paymentMethods.bankTransfers ?? []}
        value={draft.paymentMethodId}
        onChange={(paymentMethodId) => onChange({ ...draft, paymentMethodId })}
      />
      <label className="field">
        Invoice currency
        <select
          value={currency}
          onChange={(event) => {
            const currency = event.currentTarget.value;
            onChange({
              ...draft,
              currency: currency === 'USD' || currency === 'EUR' ? currency : undefined,
              items: draft.items.map((item) => {
                const product = selectedProducts.find((p) => p.id === item.productId);
                return product ? { ...item, unitPrice: priceIn(product, currency)! } : item;
              }),
            });
          }}
        >
          {Array.from(new Set([invoiceCurrency ?? settings?.currency ?? 'EUR', 'EUR', 'USD'])).map(
            (code) => (
              <option
                key={code}
                disabled={selectedProducts.some((p) => priceIn(p, code) === undefined)}
              >
                {code}
              </option>
            ),
          )}
        </select>
      </label>
      <h3 className="section-title">Invoice items</h3>
      <p className="form-note">
        English descriptions are required. Bulgarian descriptions are optional.
      </p>
      {draft.items.map((item, index) => (
        <div className="line-item" key={`${prefix}-${keys[index]}`}>
          <div className="line-heading">
            <span>
              LINE ITEM {index + 1}
              {item.taxRate ? ` · Tax ${item.taxRate}%` : ''}
            </span>
            <button
              type="button"
              aria-label={`Remove line item ${index + 1}`}
              disabled={draft.items.length === 1}
              onClick={() => {
                onChange({
                  ...draft,
                  items: draft.items.filter((_, position) => position !== index),
                });
                setKeys(keys.filter((_, position) => position !== index));
              }}
            >
              Remove
            </button>
          </div>
          {products.length > 0 && (
            <label className="field">
              Product
              <select
                value={item.productId ?? ''}
                onChange={(event) => {
                  const product = products.find((p) => p.id === event.currentTarget.value);
                  if (product) {
                    update(index, {
                      productId: product.id,
                      description: { en: product.name.en, bg: product.name.bg ?? '' },
                      unitPrice: priceIn(product, currency)!,
                    });
                  } else {
                    update(index, {
                      ...emptyItem(),
                      quantity: item.quantity,
                      productId: undefined,
                    });
                  }
                }}
              >
                <option value="">Custom line</option>
                {products.map((product) => (
                  <option
                    key={product.id}
                    value={product.id}
                    disabled={priceIn(product, currency) === undefined}
                  >
                    {(language === 'bg' && product.name.bg) || product.name.en}
                    {priceIn(product, currency) === undefined ? ` (no ${currency} price)` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div>
            <Field
              label="Description · English"
              hidden={language !== 'en'}
              readOnly={Boolean(item.productId)}
              value={item.description.en}
              onChange={(event) =>
                update(index, { description: { ...item.description, en: event.target.value } })
              }
              placeholder="e.g. Design services"
            />
            <Field
              label="Description · Bulgarian"
              hidden={language !== 'bg'}
              required={false}
              lang="bg"
              readOnly={Boolean(item.productId)}
              value={item.description.bg}
              onChange={(event) =>
                update(index, { description: { ...item.description, bg: event.target.value } })
              }
              placeholder="напр. Дизайн услуги"
            />
          </div>
          <div className="field-grid">
            <Field
              label="Quantity"
              type="number"
              min="0.000001"
              max="1000000"
              step="0.000001"
              value={Number.isNaN(item.quantity) ? '' : item.quantity}
              onChange={(event) => update(index, { quantity: event.target.valueAsNumber })}
            />
            <Field
              label={`Unit price · ${currency}`}
              type="number"
              min="0"
              max="10000000000"
              step="0.01"
              readOnly={Boolean(item.productId)}
              value={Number.isNaN(item.unitPrice) ? '' : item.unitPrice}
              onChange={(event) => update(index, { unitPrice: event.target.valueAsNumber })}
              placeholder="0.00"
            />
          </div>
        </div>
      ))}
      <button
        type="button"
        className="button"
        disabled={draft.items.length >= 100}
        onClick={() => {
          onChange({ ...draft, items: [...draft.items, emptyItem()] });
          setKeys([...keys, Math.max(...keys) + 1]);
        }}
      >
        + Add line item
      </button>
      <div className="invoice-total">
        <span>
          Total <small>({currency})</small>
        </span>
        <strong>{money(totalFor(draft.items), currency)}</strong>
      </div>
      {!invoiceCurrency && <p className="form-note">Your invoice will be created as a draft.</p>}
    </>
  );
}
