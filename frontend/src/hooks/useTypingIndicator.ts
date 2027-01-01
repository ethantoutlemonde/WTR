"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSocket } from "@/providers/SocketProvider";

const TYPING_STOP_DELAY_IN_MILLISECONDS = 2000;

type TypingUpdate = { roomId: string; userId: string; isTyping: boolean };

// qui ecrit dans le salon, et prevenir les autres quand c'est moi
export function useTypingIndicator(roomId: string) {
  const { socket } = useSocket();
  const [typingUserIds, setTypingUserIds] = useState<string[]>([]);
  // des refs : ca change rien a l'affichage
  const isTypingRef = useRef(false);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const stopTyping = useCallback(() => {
    clearTimeout(stopTimerRef.current);
    if (isTypingRef.current) {
      isTypingRef.current = false;
      socket.emit("typing:stop", { roomId });
    }
  }, [socket, roomId]);

  function reportTypedText(typedText: string) {
    if (!typedText.trim()) {
      stopTyping();
      return;
    }
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit("typing:start", { roomId });
    }
    clearTimeout(stopTimerRef.current);
    stopTimerRef.current = setTimeout(stopTyping, TYPING_STOP_DELAY_IN_MILLISECONDS);
  }

  useEffect(() => {
    function handleTypingUpdate(update: TypingUpdate) {
      if (update.roomId !== roomId) {
        return;
      }
      setTypingUserIds((currentIds) => {
        const otherIds = currentIds.filter((userId) => userId !== update.userId);
        return update.isTyping ? [...otherIds, update.userId] : otherIds;
      });
    }

    // coupure ou page quittee : les stop vont pas arriver, on repart de zero
    function resetTyping() {
      stopTyping();
      setTypingUserIds([]);
    }

    socket.on("typing:update", handleTypingUpdate);
    socket.on("disconnect", resetTyping);

    return () => {
      resetTyping();
      socket.off("typing:update", handleTypingUpdate);
      socket.off("disconnect", resetTyping);
    };
  }, [socket, roomId, stopTyping]);

  return { typingUserIds, reportTypedText };
}
