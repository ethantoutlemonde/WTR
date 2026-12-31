"use client";

import AuthForm from "@/components/AuthForm";
import TextField from "@/components/TextField";
import { sendApiRequest } from "@/lib/api";
import { decryptPrivateKeyWithPassword } from "@/lib/crypto";
import { savePrivateKey } from "@/lib/privateKeyStorage";
import type { LoginResponse } from "@/lib/types";

async function logInWithForm(formData: FormData) {
  const password = String(formData.get("password"));
  const loginResponse = await sendApiRequest<LoginResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: formData.get("email"), password }),
  });
  const privateKey = await decryptPrivateKeyWithPassword(loginResponse, password).catch(() => {
    // pas de jargon crypto a l'ecran
    throw new Error("Connexion impossible avec ce compte");
  });
  await savePrivateKey(loginResponse.user.id, privateKey);
}

export default function LoginPage() {
  return (
    <AuthForm
      title="Connexion"
      submitLabel="Se connecter"
      sendingLabel="Connexion en cours..."
      sendAuthRequest={logInWithForm}
      otherPageHref="/register"
      otherPageLabel="Pas encore de compte ? Inscription"
    >
      <TextField label="Email" name="email" type="email" autoComplete="username" required />
      <TextField label="Mot de passe" name="password" type="password" autoComplete="current-password" required />
    </AuthForm>
  );
}
