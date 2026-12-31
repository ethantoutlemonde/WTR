"use client";

import AuthForm from "@/components/AuthForm";
import TextField from "@/components/TextField";
import { sendApiRequest } from "@/lib/api";
import { encryptPrivateKeyWithPassword, exportKeyToJson, generateIdentityKeyPair } from "@/lib/crypto";
import { savePrivateKey } from "@/lib/privateKeyStorage";
import type { User } from "@/lib/types";

async function registerWithForm(formData: FormData) {
  const password = String(formData.get("password"));
  const { publicKey, privateKey } = await generateIdentityKeyPair();

  // la cle privee part chiffree, le serveur la voit jamais en clair
  const { user } = await sendApiRequest<{ user: User }>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({
      email: formData.get("email"),
      username: formData.get("username"),
      password,
      publicKey: await exportKeyToJson(publicKey),
      ...(await encryptPrivateKeyWithPassword(privateKey, password)),
    }),
  });
  await savePrivateKey(user.id, privateKey);
}

export default function RegisterPage() {
  return (
    <AuthForm
      title="Inscription"
      submitLabel="Créer mon compte"
      sendingLabel="Création en cours..."
      sendAuthRequest={registerWithForm}
      otherPageHref="/login"
      otherPageLabel="Déjà un compte ? Connexion"
    >
      <TextField label="Email" name="email" type="email" autoComplete="username" required />
      <TextField label="Pseudo" name="username" autoComplete="nickname" required />
      <TextField label="Mot de passe" name="password" type="password" autoComplete="new-password" required />
    </AuthForm>
  );
}
