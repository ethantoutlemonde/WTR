"use client";

import { useEffect, useRef } from "react";
import EncryptedImage from "@/components/EncryptedImage";
import RecallMessageButton from "@/components/RecallMessageButton";
import type { Message, ReaderNamesByMessageId } from "@/lib/types";
import { useSession } from "@/providers/SessionProvider";

function formatSendingTime(sentAt: string) {
  return new Date(sentAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

type MessageListProps = {
  roomKey: CryptoKey;
  messages: Message[];
  readerNamesByMessageId: ReaderNamesByMessageId;
  isHistoryLoaded: boolean;
  errorMessage: string;
};

export default function MessageList({
  roomKey,
  messages,
  readerNamesByMessageId,
  isHistoryLoaded,
  errorMessage,
}: MessageListProps) {
  const { currentUser } = useSession();
  const listEndRef = useRef<HTMLDivElement>(null);
  const lastMessageId = messages.at(-1)?.id;

  // on descend tout en bas a chaque nouveau message
  useEffect(() => {
    listEndRef.current?.scrollIntoView({ block: "nearest" });
  }, [lastMessageId]);

  return (
    <div className="flex flex-col gap-2">
      {errorMessage && <p className="text-danger">{errorMessage}</p>}
      {messages.length === 0 && !errorMessage && (
        <p>{isHistoryLoaded ? "Aucun message pour le moment." : "Chargement des messages..."}</p>
      )}
      <ul className="flex flex-col gap-2">
        {messages.map((message) => {
          const isMine = message.senderId === currentUser.id;
          const readerNames = readerNamesByMessageId[message.id] ?? [];
          return (
            <li
              key={message.id}
              data-message
              // les miens a droite
              className={`max-w-[80%] rounded border px-4 py-2 ${isMine ? "self-end border-accent" : "self-start border-border bg-surface"}`}
            >
              <p className="text-sm">
                <span className="font-semibold text-accent">{message.senderName}</span> {formatSendingTime(message.sentAt)}
              </p>
              {message.isRecalled ? (
                <p className="italic opacity-50">Message rappelé par {message.senderName}</p>
              ) : message.text === null ? (
                <p className="italic text-danger">Message illisible</p>
              ) : message.hasImage ? (
                <EncryptedImage messageId={message.id} roomKey={roomKey} fileName={message.text} />
              ) : (
                <p className="whitespace-pre-wrap wrap-anywhere">{message.text}</p>
              )}
              {isMine && !message.isRecalled && readerNames.length > 0 && (
                <p className="text-right text-xs opacity-50">Lu par {readerNames.join(", ")}</p>
              )}
              {isMine && <RecallMessageButton messageId={message.id} isRecalled={message.isRecalled} />}
            </li>
          );
        })}
      </ul>
      {/* la marge laisse le champ de saisie visible sous le dernier message */}
      <div ref={listEndRef} className="scroll-mb-40" />
    </div>
  );
}
