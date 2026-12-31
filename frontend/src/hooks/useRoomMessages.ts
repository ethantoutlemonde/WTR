"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { decryptText } from "@/lib/crypto";
import type { JoinedRoom, Message, ServerMessage } from "@/lib/types";
import { useSocket } from "@/providers/SocketProvider";

function addMessage(messages: Message[], newMessage: Message) {
  if (messages.some((message) => message.id === newMessage.id)) {
    return messages;
  }
  // le dechiffrement est async, on retrie pour garder l'ordre
  return [...messages, newMessage].sort((first, second) => first.sentAt.localeCompare(second.sentAt));
}

export function useRoomMessages(roomId: string, roomKey: CryptoKey) {
  const { socket, sendSocketEvent } = useSocket();
  const [messages, setMessages] = useState<Message[]>([]);
  const [historyErrorMessage, setHistoryErrorMessage] = useState("");
  const [isHistoryLoaded, setIsHistoryLoaded] = useState(false);

  // useEffectEvent : la cle change d'objet a chaque reconnexion, faut pas relancer l'effet pour ca
  const openMessage = useEffectEvent(async ({ ciphertext, nonce, ...message }: ServerMessage): Promise<Message> => {
    const text = await decryptText(roomKey, ciphertext, nonce).catch(() => null);
    return { ...message, text };
  });

  useEffect(() => {
    async function loadHistory() {
      try {
        const { messages: serverMessages } = await sendSocketEvent<JoinedRoom>("room:join", { roomId });
        const history = await Promise.all(serverMessages.map((serverMessage) => openMessage(serverMessage)));
        // on fusionne : des messages ont pu arriver en direct pendant le chargement
        setMessages((currentMessages) => history.reduce(addMessage, currentMessages));
        setHistoryErrorMessage("");
        setIsHistoryLoaded(true);
      } catch (error) {
        setHistoryErrorMessage((error as Error).message);
      }
    }

    async function handleNewMessage(serverMessage: ServerMessage) {
      // le socket recoit les messages de tous mes salons
      if (serverMessage.roomId !== roomId) {
        return;
      }
      const message = await openMessage(serverMessage);
      setMessages((currentMessages) => addMessage(currentMessages, message));
    }

    socket.on("message:new", handleNewMessage);
    socket.on("connect", loadHistory);
    // deja connecte : l'evenement connect viendra pas. Relance aussi quand on revient sur la page
    if (socket.connected) {
      loadHistory();
    }

    return () => {
      socket.off("message:new", handleNewMessage);
      socket.off("connect", loadHistory);
    };
  }, [socket, sendSocketEvent, roomId]);

  return { messages, isHistoryLoaded, historyErrorMessage };
}
