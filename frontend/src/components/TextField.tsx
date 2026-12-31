import type { InputHTMLAttributes } from "react";

type TextFieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string };

export default function TextField({ label, ...inputProps }: TextFieldProps) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      <input
        className="rounded border border-border bg-surface px-3 py-2 text-base outline-none focus:border-accent disabled:opacity-50"
        {...inputProps}
      />
    </label>
  );
}
