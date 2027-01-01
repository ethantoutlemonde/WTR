"use client";

import { useState, type SubmitEvent } from "react";
import Button from "@/components/Button";
import TextField from "@/components/TextField";

type SingleFieldFormProps = {
  label: string;
  name: string;
  buttonLabel: string;
  maxLength?: number;
  isDisabled?: boolean;
  onValueChange?: (value: string) => void;
  // renvoie un message de confirmation, ou "" si y'a rien a dire
  sendValue: (value: string) => Promise<string>;
};

// un champ + un bouton : creer un salon, inviter, envoyer un message
export default function SingleFieldForm({
  label,
  name,
  buttonLabel,
  maxLength,
  isDisabled = false,
  onValueChange,
  sendValue,
}: SingleFieldFormProps) {
  const [errorMessage, setErrorMessage] = useState("");
  const [confirmationMessage, setConfirmationMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  async function sendForm(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.namedItem(name) as HTMLInputElement;
    const sentValue = input.value;
    setErrorMessage("");
    setConfirmationMessage("");
    setIsSending(true);

    try {
      setConfirmationMessage(await sendValue(sentValue));
      // on retire que ce qui est parti, ce qui a ete tape pendant l'envoi reste
      if (input.value.startsWith(sentValue)) {
        input.value = input.value.slice(sentValue.length);
      }
    } catch (error) {
      setErrorMessage((error as Error).message);
    }
    setIsSending(false);
  }

  return (
    <form onSubmit={sendForm} className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <TextField
            label={label}
            name={name}
            maxLength={maxLength}
            disabled={isDisabled}
            autoComplete="off"
            required
            onChange={(event) => onValueChange?.(event.target.value)}
          />
        </div>
        <Button type="submit" disabled={isSending || isDisabled}>
          {buttonLabel}
        </Button>
      </div>
      {errorMessage && (
        <p role="alert" className="text-sm text-danger">
          {errorMessage}
        </p>
      )}
      {confirmationMessage && <p className="text-sm text-accent">{confirmationMessage}</p>}
    </form>
  );
}
