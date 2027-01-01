"use client";

import { useState, type ChangeEvent } from "react";
import SingleFieldForm from "@/components/SingleFieldForm";
import { encodeBase64, encryptBytes, encryptText } from "@/lib/crypto";
import { IMAGE_TIMEOUT_IN_MILLISECONDS, useSocket } from "@/providers/SocketProvider";

const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
// meme limite cote back
const MAXIMUM_IMAGE_BYTES = 4 * 1024 * 1024;

type MessageFormProps = { roomId: string; roomKey: CryptoKey; onTextChange: (text: string) => void };

export default function MessageForm({ roomId, roomKey, onTextChange }: MessageFormProps) {
  const { sendSocketEvent, isConnectionLost } = useSocket();
  const [isSendingImage, setIsSendingImage] = useState(false);
  const [imageErrorMessage, setImageErrorMessage] = useState("");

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

  async function sendImage(imageFile: File) {
    if (!ACCEPTED_IMAGE_TYPES.includes(imageFile.type)) {
      throw new Error("Seulement les images png, jpeg ou webp");
    }
    if (imageFile.size > MAXIMUM_IMAGE_BYTES) {
      throw new Error("L'image dépasse 4 Mo");
    }
    // 2 chiffrements, donc 2 nonces differents : le nom du fichier et l'image
    const encryptedName = await encryptText(roomKey, imageFile.name);
    const { ciphertext, nonce } = await encryptBytes(roomKey, new Uint8Array(await imageFile.arrayBuffer()));
    const image = { ciphertext, nonce: encodeBase64(nonce) };
    await sendSocketEvent("message:send", { roomId, ...encryptedName, image }, IMAGE_TIMEOUT_IN_MILLISECONDS);
  }

  async function sendChosenImage(event: ChangeEvent<HTMLInputElement>) {
    const fileInput = event.target;
    const imageFile = fileInput.files?.[0];
    if (!imageFile) {
      return;
    }
    // vide tout de suite, pour pouvoir rechoisir le meme fichier
    fileInput.value = "";
    setImageErrorMessage("");
    setIsSendingImage(true);
    try {
      await sendImage(imageFile);
    } catch (error) {
      setImageErrorMessage((error as Error).message);
    }
    setIsSendingImage(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <SingleFieldForm
        label="Message"
        name="messageText"
        buttonLabel="Envoyer"
        maxLength={2000}
        isDisabled={isConnectionLost}
        onValueChange={onTextChange}
        sendValue={sendMessage}
      />
      <label className="cursor-pointer self-start text-sm underline focus-within:text-accent hover:text-accent has-disabled:cursor-wait has-disabled:opacity-50">
        {isSendingImage ? "Envoi en cours..." : "Joindre une image"}
        <input
          type="file"
          name="image"
          accept={ACCEPTED_IMAGE_TYPES.join()}
          onChange={sendChosenImage}
          disabled={isSendingImage || isConnectionLost}
          className="sr-only"
        />
      </label>
      {imageErrorMessage && (
        <p role="alert" className="text-sm text-danger">
          {imageErrorMessage}
        </p>
      )}
    </div>
  );
}
