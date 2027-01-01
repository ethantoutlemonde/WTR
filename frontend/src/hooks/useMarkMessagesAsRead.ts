"use client";

import { useEffect, useEffectEvent } from "react";
import type { Message, ReaderNamesByMessageId } from "@/lib/types";
import { useSession } from "@/providers/SessionProvider";
import { useSocket } from "@/providers/SocketProvider";

// le back refuse au dela
const MAXIMUM_MESSAGES_PER_READ = 500;

// un message est lu que si la fenetre a le focus, sinon le rappel sert a rien
export function useMarkMessagesAsRead(
  roomId: string,
  messages: Message[],
  readerNamesByMessageId: ReaderNamesByMessageId,
) {
  const { currentUser } = useSession();
  const { sendSocketEvent, isConnectionLost } = useSocket();

  const unreadMessageIds = messages
    .filter(
      (message) =>
        message.senderId !== currentUser.id &&
        !message.isRecalled &&
        !readerNamesByMessageId[message.id]?.includes(currentUser.username),
    )
    .map((message) => message.id);
  const unreadMessagesKey = unreadMessageIds.join();

  const markAsRead = useEffectEvent(() => {
    if (!document.hasFocus() || unreadMessageIds.length === 0) {
      return;
    }
    const messageIds = unreadMessageIds.slice(-MAXIMUM_MESSAGES_PER_READ);
    // rate ? on retentera au prochain focus ou message
    sendSocketEvent("message:read", { roomId, messageIds }).catch(() => {});
  });

  // nouveau message non lu, retour du serveur, ou retour sur la fenetre
  useEffect(() => {
    const handleWindowFocus = () => markAsRead();
    handleWindowFocus();
    window.addEventListener("focus", handleWindowFocus);
    return () => window.removeEventListener("focus", handleWindowFocus);
  }, [unreadMessagesKey, isConnectionLost]);
}
