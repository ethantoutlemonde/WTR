"use client";

import { useRouter } from "next/navigation";
import { useState, type SubmitEvent } from "react";
import Button from "@/components/Button";
import TextField from "@/components/TextField";
import { sendApiRequest } from "@/lib/api";
import { decryptPrivateKeyWithPassword } from "@/lib/crypto";
import { savePrivateKey } from "@/lib/privateKeyStorage";
import type { LoginResponse } from "@/lib/types";

export default function LoginPage() {
  const router = useRouter();
  const [errorMessage, setErrorMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  async function sendLoginForm(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const loginForm = event.currentTarget;
    const formData = new FormData(loginForm);
    const password = String(formData.get("password"));
    setErrorMessage("");
    setIsSending(true);

    try {
      const loginResponse = await sendApiRequest<LoginResponse>("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: formData.get("email"), password }),
      });
      const privateKey = await decryptPrivateKeyWithPassword(loginResponse, password).catch(() => {
        // pas de jargon crypto a l'ecran
        throw new Error("Connexion impossible avec ce compte");
      });
      await savePrivateKey(loginResponse.user.id, privateKey);

      // next garde la page en memoire : on vide pour pas retrouver le mdp au retour
      loginForm.reset();
      router.push("/");
    } catch (error) {
      setErrorMessage((error as Error).message);
    }
    setIsSending(false);
  }

  return (
    <main className="flex flex-1 items-center justify-center p-4">
      {/* post : si on valide avant que le js soit charge, le mdp finit pas dans l'url */}
      <form method="post" onSubmit={sendLoginForm} className="flex w-full max-w-sm flex-col gap-4">
        <h1 className="text-2xl font-semibold">Connexion</h1>
        <TextField label="Email" name="email" type="email" autoComplete="email" required />
        <TextField label="Mot de passe" name="password" type="password" autoComplete="current-password" required />
        {errorMessage && (
          <p role="alert" className="text-sm text-danger">
            {errorMessage}
          </p>
        )}
        <Button type="submit" disabled={isSending}>
          {isSending ? "Connexion en cours..." : "Se connecter"}
        </Button>
      </form>
    </main>
  );
}
