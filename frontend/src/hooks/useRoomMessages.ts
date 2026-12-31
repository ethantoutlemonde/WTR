"use client";

import { useEffect, useState } from "react";
import { decryptText } from "@/lib/crypto";
import type { Message, ServerMessage } from "@/lib/types";
import { useSocket } from "@/providers/SocketProvider";

function addMessage(messages: Message[], newMessage: Message) {
  if (messages.some((message) => message.id === newMessage.id)) {
    return messages;
  }
  // le dechiffrement est async, on retrie pour garder l'ordre
  return [...messages, newMessage].sort((first, second) => first.sentAt.localeCompare(second.sentAt));
}

export function useRoomMessages(roomId: string, roomKey: CryptoKey) {
  const { socket } = useSocket();
  const [messages, setMessages] = useState<Message[]>([]);

  useEffect(() => {
    async function handleNewMessage({ ciphertext, nonce, ...message }: ServerMessage) {
      // le socket recoit les messages de tous mes salons
      if (message.roomId !== roomId) {
        return;
      }
      const text = await decryptText(roomKey, ciphertext, nonce).catch(() => null);
      setMessages((currentMessages) => addMessage(currentMessages, { ...message, text }));
    }

    socket.on("message:new", handleNewMessage);
    return () => {
      socket.off("message:new", handleNewMessage);
    };
  }, [socket, roomId, roomKey]);

  return messages;
}
