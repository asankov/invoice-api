export type Language = 'en' | 'bg';

export default function LanguageSwitch({
  language,
  onChange,
}: {
  language: Language;
  onChange: (language: Language) => void;
}) {
  return (
    <div className="language-switch" role="group" aria-label="Form language">
      <button type="button" aria-pressed={language === 'en'} onClick={() => onChange('en')}>
        <span aria-hidden="true">🇬🇧</span> EN
      </button>
      <button type="button" aria-pressed={language === 'bg'} onClick={() => onChange('bg')}>
        <span aria-hidden="true">🇧🇬</span> BG
      </button>
    </div>
  );
}
