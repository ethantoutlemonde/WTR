import type { InputHTMLAttributes } from "react";

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string };

// partage avec les textarea
export const FIELD_CLASS_NAME =
  "rounded border border-border bg-surface px-3 py-2 text-base outline-none focus:border-accent disabled:opacity-50";

export default function TextField({ label, ...inputProps }: TextFieldProps) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <input className={FIELD_CLASS_NAME} {...inputProps} />
    </label>
  );
}
