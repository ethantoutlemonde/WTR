"use client";

import { useState } from "react";
import { useSocket } from "@/providers/SocketProvider";

type RecallMessageButtonProps = { messageId: string; isRecalled: boolean };

// reste affiche meme si ca va etre refuse : c'est le serveur qui decide
export default function RecallMessageButton({ messageId, isRecalled }: RecallMessageButtonProps) {
  const { sendSocketEvent } = useSocket();
  const [errorMessage, setErrorMessage] = useState("");
  const [confirmationMessage, setConfirmationMessage] = useState("");

  async function recallMessage() {
    setErrorMessage("");
    try {
      await sendSocketEvent("message:recall", { messageId });
      setConfirmationMessage("Rappel effectué");
    } catch (error) {
      setErrorMessage((error as Error).message);
    }
  }

  return (
    <div className="flex items-center justify-end gap-2 text-xs">
      {errorMessage && (
        <p role="alert" className="text-danger">
          {errorMessage}
        </p>
      )}
      {confirmationMessage && <p className="text-accent">{confirmationMessage}</p>}
      {!isRecalled && (
        <button type="button" onClick={recallMessage} className="cursor-pointer underline hover:text-accent">
          Rappeler
        </button>
      )}
    </div>
  );
}
