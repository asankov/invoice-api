type Translation = { en: string; bg: string };

type Props = {
  label: string;
  name?: string;
  placeholder?: Translation;
  defaultValue?: Partial<Record<keyof Translation, string | null | undefined>> | undefined;
  value?: Translation;
  onChange?: (value: Translation) => void;
  multiline?: boolean;
  readOnly?: boolean;
};

export default function BilingualField({
  label,
  name,
  placeholder,
  defaultValue,
  value,
  onChange,
  multiline = false,
  readOnly,
}: Props) {
  return (
    <div className="field bilingual-field" role="group" aria-label={label}>
      {label}
      {multiline && <small> · optional</small>}
      {(['en', 'bg'] as const).map((lang) => {
        const required = !multiline && lang === 'en';
        const props = {
          lang,
          name: name && `${name}-${lang}`,
          'aria-label': `${label} · ${lang === 'en' ? 'English' : 'Bulgarian'}${required ? '' : ' · optional'}`,
          required,
          readOnly,
          maxLength: 2000,
          placeholder: placeholder?.[lang],
          defaultValue: defaultValue?.[lang] ?? undefined,
        };
        return (
          <label key={lang} className="translation-row">
            <span aria-hidden="true">{lang.toUpperCase()}</span>
            {multiline ? (
              <textarea {...props} rows={3} />
            ) : (
              <input
                {...props}
                value={value?.[lang]}
                onChange={
                  value && onChange
                    ? (event) => onChange({ ...value, [lang]: event.target.value })
                    : undefined
                }
              />
            )}
          </label>
        );
      })}
    </div>
  );
}
