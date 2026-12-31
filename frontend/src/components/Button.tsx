import type { ButtonHTMLAttributes } from "react";

export default function Button(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className="cursor-pointer rounded bg-accent px-4 py-2 font-semibold text-background disabled:cursor-wait disabled:opacity-50"
      {...props}
    />
  );
}
