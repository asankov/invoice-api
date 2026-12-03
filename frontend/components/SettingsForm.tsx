import { useState } from 'react';
import type { SubmitEvent } from 'react';
import { api } from '../lib/api';
import { errorMessage } from '../lib/format';
import type { Settings } from '../lib/types';
import Field from './Field';

export default function SettingsForm({
  settings,
  onSave,
}: {
  settings: Settings | null;
  onSave: (settings: Settings) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? '').trim();
    const body: Settings = {
      companyName: { en: value('company-name-en'), bg: value('company-name-bg') },
      companyAddress: {
        en: value('company-address-en') || null,
        bg: value('company-address-bg') || null,
      },
      companyNumber: value('company-number') || null,
      currency: value('currency').toUpperCase(),
    };
    setSaving(true);
    setError('');
    try {
      if (!body.companyName.en || !body.companyName.bg) {
        throw new Error('Please enter the company name in both languages.');
      }
      if (!/^[A-Z]{3}$/.test(body.currency)) {
        throw new Error('Use a three-letter currency code, such as EUR.');
      }
      onSave(await api.saveSettings(body));
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="settings-panel" aria-label="Company settings">
      <form onSubmit={submit}>
        <p className="form-note">
          Your company name is required in English and Bulgarian. Addresses and registration number
          are optional.
        </p>
        <fieldset disabled={saving} className="form-fields">
          <div className="field-grid">
            <Field
              label="Company name · English"
              name="company-name-en"
              defaultValue={settings?.companyName.en}
            />
            <Field
              label="Company name · Bulgarian"
              name="company-name-bg"
              lang="bg"
              defaultValue={settings?.companyName.bg}
            />
            <Field
              label="Company address · English"
              name="company-address-en"
              required={false}
              defaultValue={settings?.companyAddress?.en ?? ''}
            />
            <Field
              label="Company address · Bulgarian"
              name="company-address-bg"
              lang="bg"
              required={false}
              defaultValue={settings?.companyAddress?.bg ?? ''}
            />
            <Field
              label="Company / registration number"
              name="company-number"
              required={false}
              maxLength={200}
              defaultValue={settings?.companyNumber ?? ''}
            />
            <Field
              label="Currency"
              name="currency"
              pattern="[A-Za-z]{3}"
              maxLength={3}
              defaultValue={settings?.currency ?? 'EUR'}
            />
          </div>
        </fieldset>
        <p className="form-note">
          Use a three-letter currency code. New invoices use this currency; existing invoices keep
          their original currency.
        </p>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <div className="settings-actions">
          <button className="button primary" disabled={saving}>
            {saving ? 'Saving…' : settings ? 'Save changes' : 'Save company settings'}
          </button>
        </div>
      </form>
    </section>
  );
}
