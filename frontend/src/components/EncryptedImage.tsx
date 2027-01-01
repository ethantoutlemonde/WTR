"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { decodeBase64, decryptBytes } from "@/lib/crypto";
import { IMAGE_TIMEOUT_IN_MILLISECONDS, useSocket } from "@/providers/SocketProvider";

type EncryptedImageProps = { messageId: string; roomKey: CryptoKey; fileName: string };
type ServerImage = { ciphertext: ArrayBuffer; nonce: string };

export default function EncryptedImage({ messageId, roomKey, fileName }: EncryptedImageProps) {
  const { sendSocketEvent } = useSocket();
  const [imageUrl, setImageUrl] = useState("");
  const [hasFailed, setHasFailed] = useState(false);

  // useEffectEvent : la cle change d'objet a la reconnexion, on recharge pas pour ca
  const decryptImage = useEffectEvent(({ ciphertext, nonce }: ServerImage) =>
    decryptBytes(roomKey, new Uint8Array(ciphertext), decodeBase64(nonce)),
  );

  useEffect(() => {
    let isOutdated = false;
    let createdUrl = "";

    async function loadImage() {
      try {
        const serverImage = await sendSocketEvent<ServerImage>(
          "image:get",
          { messageId },
          IMAGE_TIMEOUT_IN_MILLISECONDS,
        );
        const bytes = await decryptImage(serverImage);
        if (!isOutdated) {
          // jamais un type vide : le navigateur pourrait ouvrir ca comme une page
          createdUrl = URL.createObjectURL(new Blob([bytes], { type: "image/png" }));
          setImageUrl(createdUrl);
        }
      } catch {
        if (!isOutdated) {
          setHasFailed(true);
        }
      }
    }

    loadImage();
    return () => {
      isOutdated = true;
      URL.revokeObjectURL(createdUrl);
      setImageUrl("");
      setHasFailed(false);
    };
  }, [messageId, sendSocketEvent]);

  return (
    // taille fixe : la liste saute pas quand l'image arrive
    <div className="flex h-48 w-64 max-w-full items-center justify-center">
      {imageUrl && !hasFailed ? (
        // eslint-disable-next-line @next/next/no-img-element -- url locale, rien a optimiser
        <img src={imageUrl} alt={fileName} onError={() => setHasFailed(true)} className="max-h-full max-w-full" />
      ) : (
        <p className="text-sm italic opacity-50">
          {hasFailed ? "Image impossible à afficher" : "Chargement de l'image..."}
        </p>
      )}
    </div>
  );
}
