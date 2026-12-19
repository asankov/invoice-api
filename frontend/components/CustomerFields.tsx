import AddressFields from './AddressFields';
import Field from './Field';
import type { Language } from './LanguageSwitch';

export default function CustomerFields({ language }: { language: Language }) {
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
          placeholder="Company or full name"
        />
        <Field
          label="Name · Bulgarian"
          hidden={language !== 'bg'}
          required={false}
          name="name-bg"
          placeholder="Име на фирма или лице"
          lang="bg"
        />
        <AddressFields language={language} />
      </div>
      <Field
        label="Contact number"
        name="number"
        type="tel"
        required={false}
        maxLength={200}
        placeholder="+359 …"
      />
    </>
  );
}
