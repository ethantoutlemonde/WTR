"use client";

import SingleFieldForm from "@/components/SingleFieldForm";
import { encryptText } from "@/lib/crypto";
import { useSocket } from "@/providers/SocketProvider";

type MessageFormProps = { roomId: string; roomKey: CryptoKey; onTextChange: (text: string) => void };

export default function MessageForm({ roomId, roomKey, onTextChange }: MessageFormProps) {
  const { sendSocketEvent, isConnectionLost } = useSocket();

  async function sendMessage(text: string) {
    // envoye = j'ecris plus
    onTextChange("");
    // que des espaces : on envoie pas de bulle vide
    if (!text.trim()) {
      return "";
    }
    await sendSocketEvent("message:send", { roomId, ...(await encryptText(roomKey, text)) });
    return "";
  }

  return (
    <SingleFieldForm
      label="Message"
      name="messageText"
      buttonLabel="Envoyer"
      maxLength={2000}
      isDisabled={isConnectionLost}
      onValueChange={onTextChange}
      sendValue={sendMessage}
    />
  );
}
