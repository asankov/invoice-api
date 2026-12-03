import type { InputHTMLAttributes } from 'react';

export default function Field({
  label,
  required = true,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="field">
      {label}
      {!required && <small> · optional</small>}
      <input required={required} maxLength={2000} {...input} />
    </label>
  );
}
