import type { Customer } from '../lib/types';
import AddressFields from './AddressFields';
import Field from './Field';
import BilingualField from './BilingualField';

export default function CustomerFields({ customer }: { customer: Customer | undefined }) {
  return (
    <>
      <p className="form-note">
        English name is required. Bulgarian translations and addresses are optional.
      </p>
      <div className="field-grid">
        <BilingualField
          label="Name"
          name="name"
          defaultValue={customer?.name}
          placeholder={{ en: 'Company or full name', bg: 'Име на фирма или лице' }}
        />
        <AddressFields address={customer?.address} />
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
