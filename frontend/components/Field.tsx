import type { InputHTMLAttributes } from 'react';

export default function Field({
  label,
  required = true,
  hidden = false,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="field" hidden={hidden}>
      {label}
      {!required && <small> · optional</small>}
      <input required={required && !hidden} maxLength={2000} {...input} />
    </label>
  );
}
