"use client";

import { useState, type SubmitEvent } from "react";
import Button from "@/components/Button";
import TextField, { FIELD_CLASS_NAME } from "@/components/TextField";
import { sendApiRequest } from "@/lib/api";

export default function PublishNewsForm() {
  const [errorMessage, setErrorMessage] = useState("");
  const [confirmationMessage, setConfirmationMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  async function publishNews(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const { title, content } = Object.fromEntries(new FormData(form));
    setErrorMessage("");
    setConfirmationMessage("");
    setIsSending(true);

    try {
      await sendApiRequest("/api/news", { method: "POST", body: JSON.stringify({ title, content }) });
      // on vide que si c'est parti, sinon l'admin perd son texte
      form.reset();
      setConfirmationMessage("Actualité publiée");
    } catch (error) {
      setErrorMessage((error as Error).message);
    }
    setIsSending(false);
  }

  return (
    <form onSubmit={publishNews} className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Publier une actualité</h2>
      {/* bloque pendant l'envoi, sinon le reset efface ce qui vient d'etre tape */}
      <fieldset disabled={isSending} className="flex flex-col gap-4">
        <TextField label="Titre" name="title" maxLength={100} autoComplete="off" required />
        <label className="flex flex-col gap-1 text-sm">
          Contenu
          <textarea name="content" rows={6} maxLength={5000} className={FIELD_CLASS_NAME} required />
        </label>
        <Button type="submit">{isSending ? "Publication..." : "Publier"}</Button>
      </fieldset>
      {errorMessage && (
        <p role="alert" className="text-sm text-danger">
          {errorMessage}
        </p>
      )}
      {confirmationMessage && <p className="text-sm text-accent">{confirmationMessage}</p>}
    </form>
  );
}
