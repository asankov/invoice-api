import type { Customer } from '../lib/types';
import type { Language } from './LanguageSwitch';

export function readAddress(fields: FormData, prefix = '') {
  function lineText(language: Language) {
    const text = String(fields.get(`${prefix}address-${language}`) ?? '');
    return text.trim() ? text : null;
  }
  return { en: lineText('en'), bg: lineText('bg') };
}

export default function AddressFields({
  language,
  company = false,
  address,
}: {
  language: Language;
  company?: boolean;
  address?: Customer['address'];
}) {
  return (['en', 'bg'] as const).map((lang) => (
    <label key={lang} className="field" hidden={language !== lang}>
      {company ? 'Company address' : 'Address'} · {lang === 'en' ? 'English' : 'Bulgarian'}
      <small> · optional</small>
      <textarea
        name={`${company ? 'company-' : ''}address-${lang}`}
        lang={lang}
        defaultValue={address?.[lang] ?? ''}
        rows={3}
        maxLength={2000}
        placeholder={lang === 'en' ? 'Street\nCity, postal code' : 'Улица\nГрад, пощенски код'}
      />
    </label>
  ));
}
