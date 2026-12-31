"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef, useState, type ReactNode, type SubmitEvent } from "react";
import Button from "@/components/Button";

type AuthFormProps = {
  title: string;
  submitLabel: string;
  sendingLabel: string;
  sendAuthRequest: (formData: FormData) => Promise<void>;
  otherPageHref: string;
  otherPageLabel: string;
  children: ReactNode;
};

// base commune a la connexion et a l'inscription
export default function AuthForm({
  title,
  submitLabel,
  sendingLabel,
  sendAuthRequest,
  otherPageHref,
  otherPageLabel,
  children,
}: AuthFormProps) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  // next garde les pages quittees en memoire : on vide tout en partant (surtout le mdp)
  useLayoutEffect(() => {
    const form = formRef.current;
    return () => {
      form?.reset();
      setErrorMessage("");
    };
  }, []);

  async function sendForm(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setErrorMessage("");
    setIsSending(true);

    try {
      await sendAuthRequest(formData);
      router.push("/");
    } catch (error) {
      setErrorMessage((error as Error).message);
    }
    setIsSending(false);
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      {/* post : si on valide avant que le js soit charge, le mdp finit pas dans l'url */}
      <form ref={formRef} method="post" onSubmit={sendForm} className="flex w-full max-w-sm flex-col gap-4">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {children}
        {errorMessage && (
          <p role="alert" className="text-sm text-danger">
            {errorMessage}
          </p>
        )}
        <Button type="submit" disabled={isSending}>
          {isSending ? sendingLabel : submitLabel}
        </Button>
        <Link href={otherPageHref} className="text-center text-sm text-accent hover:underline">
          {otherPageLabel}
        </Link>
      </form>
    </main>
  );
}
