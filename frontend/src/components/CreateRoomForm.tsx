"use client";

import { useState, type SubmitEvent } from "react";
import Button from "@/components/Button";
import TextField from "@/components/TextField";
import { generateRoomKey, wrapRoomKey } from "@/lib/crypto";
import { useSession } from "@/providers/SessionProvider";
import { useSocket } from "@/providers/SocketProvider";

export default function CreateRoomForm() {
  const { currentUser, privateKey } = useSession();
  const { sendSocketEvent } = useSocket();
  const [errorMessage, setErrorMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  async function sendCreateRoomForm(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const createRoomForm = event.currentTarget;
    const name = new FormData(createRoomForm).get("name");
    setErrorMessage("");
    setIsSending(true);

    try {
      // la cle du salon est creee ici, le serveur la voit jamais en clair
      const roomKey = await generateRoomKey();
      const creator = { userId: currentUser.id, ...(await wrapRoomKey(roomKey, privateKey, currentUser.publicKey)) };
      // le salon arrive dans la liste via room:added
      await sendSocketEvent("room:create", { type: "GROUP", name, members: [creator] });
      createRoomForm.reset();
    } catch (error) {
      setErrorMessage((error as Error).message);
    }
    setIsSending(false);
  }

  return (
    <form onSubmit={sendCreateRoomForm} className="flex flex-col gap-2">
      <div className="flex items-end gap-2">
        <div className="flex-1">
          <TextField label="Nouveau salon" name="name" required />
        </div>
        <Button type="submit" disabled={isSending}>
          Créer
        </Button>
      </div>
      {errorMessage && (
        <p role="alert" className="text-sm text-danger">
          {errorMessage}
        </p>
      )}
    </form>
  );
}
