import type { Settings } from '../lib/types';
import Field from './Field';

type Methods = Settings['paymentMethods'];
export function MethodSelect({
  label,
  bankTransfers,
  value,
  onChange,
}: {
  label: string;
  bankTransfers: Methods['bankTransfers'];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <label className="field">
      {label}
      <select value={value} onChange={(event) => onChange(event.currentTarget.value)}>
        {!value && <option value="">Keep existing payment details</option>}
        <option value="cash">Cash</option>
        {bankTransfers.map(({ id, nickname, bank, iban }, index) => (
          <option key={id} value={id}>
            Bank transfer · {nickname?.trim() || bank || `Account ${index + 1}`}
            {iban && ` · ${iban}`}
          </option>
        ))}
      </select>
    </label>
  );
}

export function PaymentMethods({
  methods,
  onChange,
}: {
  methods: Methods;
  onChange: (methods: Methods) => void;
}) {
  const { bankTransfers, defaultId } = methods;
  return (
    <>
      <h3 className="section-title">Payment methods</h3>
      <p className="form-note">
        The default is selected for new invoices. Changes here leave existing invoices unchanged.
      </p>
      <MethodSelect
        label="Default payment method"
        value={defaultId}
        bankTransfers={bankTransfers}
        onChange={(id) => onChange({ ...methods, defaultId: id })}
      />
      {bankTransfers.map((account, index) => {
        function update(field: 'nickname' | 'bankBg' | 'bank' | 'iban' | 'bic', value: string) {
          onChange({
            ...methods,
            bankTransfers: bankTransfers.map((item) =>
              item.id === account.id ? { ...item, [field]: value } : item,
            ),
          });
        }
        return (
          <div key={account.id} className="line-item">
            <div className="line-heading">
              <span>BANK TRANSFER {index + 1}</span>
              <button
                type="button"
                aria-label={`Remove bank transfer ${index + 1}`}
                onClick={() =>
                  onChange({
                    defaultId: defaultId === account.id ? 'cash' : defaultId,
                    bankTransfers: bankTransfers.filter((item) => item.id !== account.id),
                  })
                }
              >
                Remove
              </button>
            </div>
            <Field
              label="Private nickname"
              required={false}
              maxLength={200}
              value={account.nickname ?? ''}
              onChange={(event) => update('nickname', event.currentTarget.value)}
            />
            <div className="field-grid">
              <Field
                label="Bank"
                maxLength={200}
                value={account.bank}
                onChange={(event) => update('bank', event.currentTarget.value)}
              />
              <Field
                label="Bank · Bulgarian"
                lang="bg"
                required={false}
                maxLength={200}
                value={account.bankBg ?? ''}
                onChange={(event) => update('bankBg', event.currentTarget.value)}
              />
              <Field
                label="BIC/SWIFT"
                maxLength={20}
                value={account.bic}
                onChange={(event) => update('bic', event.currentTarget.value)}
              />
            </div>
            <Field
              label="IBAN"
              maxLength={64}
              value={account.iban}
              onChange={(event) => update('iban', event.currentTarget.value)}
            />
          </div>
        );
      })}
      <button
        className="button"
        type="button"
        onClick={() =>
          onChange({
            ...methods,
            bankTransfers: [
              ...bankTransfers,
              { id: crypto.randomUUID(), bank: '', iban: '', bic: '' },
            ],
          })
        }
      >
        Add bank transfer
      </button>
    </>
  );
}
