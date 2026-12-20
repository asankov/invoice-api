import type { Customer } from '../lib/types';
import BilingualField from './BilingualField';

export function readAddress(fields: FormData, prefix = '') {
  function lineText(language: 'en' | 'bg') {
    const text = String(fields.get(`${prefix}address-${language}`) ?? '');
    return text.trim() ? text : null;
  }
  return { en: lineText('en'), bg: lineText('bg') };
}

export default function AddressFields({
  company = false,
  address,
}: {
  company?: boolean;
  address?: Customer['address'];
}) {
  return (
    <BilingualField
      multiline
      label={company ? 'Company address' : 'Address'}
      name={company ? 'company-address' : 'address'}
      defaultValue={address}
      placeholder={{ en: 'Street\nCity, postal code', bg: 'Улица\nГрад, пощенски код' }}
    />
  );
}
