import type { Customer } from '../lib/types';
import AddressFields from './AddressFields';
import Field from './Field';
import type { Language } from './LanguageSwitch';

export default function CustomerFields({
  language,
  customer,
}: {
  language: Language;
  customer: Customer | undefined;
}) {
  return (
    <>
      <p className="form-note">
        English name is required. Bulgarian translations and addresses are optional.
      </p>
      <div className="field-grid">
        <Field
          hidden={language !== 'en'}
          label="Name · English"
          name="name-en"
          defaultValue={customer?.name.en}
          placeholder="Company or full name"
        />
        <Field
          label="Name · Bulgarian"
          hidden={language !== 'bg'}
          required={false}
          name="name-bg"
          defaultValue={customer?.name.bg ?? ''}
          placeholder="Име на фирма или лице"
          lang="bg"
        />
        <AddressFields address={customer?.address} language={language} />
      </div>
      <Field
        label="Contact number"
        name="number"
        defaultValue={customer?.number ?? ''}
        type="tel"
        required={false}
        maxLength={200}
        placeholder="+359 …"
      />
    </>
  );
}
