import Field from './Field';

export default function CustomerFields() {
  return (
    <>
      <p className="form-note">
        Add both name translations so your invoices are ready in either language. Addresses are
        optional.
      </p>
      <div className="field-grid">
        <Field label="Name · English" name="name-en" placeholder="Company or full name" />
        <Field
          label="Name · Bulgarian"
          name="name-bg"
          placeholder="Име на фирма или лице"
          lang="bg"
        />
        <Field
          label="Address · English"
          name="address-en"
          required={false}
          placeholder="Street, city, postal code"
        />
        <Field
          label="Address · Bulgarian"
          name="address-bg"
          required={false}
          placeholder="Улица, град, пощенски код"
          lang="bg"
        />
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
