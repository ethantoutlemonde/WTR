import type { Message } from "@/lib/types";

function formatSendingTime(sentAt: string) {
  return new Date(sentAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
}

export default function MessageList({ messages }: { messages: Message[] }) {
  return (
    <ul className="flex flex-col gap-2">
      {messages.map((message) => (
        <li key={message.id} data-message className="rounded border border-border bg-surface px-4 py-2">
          <p className="text-sm">
            <span className="font-semibold text-accent">{message.senderName}</span> {formatSendingTime(message.sentAt)}
          </p>
          {message.text === null ? (
            <p className="italic text-danger">Message illisible</p>
          ) : (
            <p className="whitespace-pre-wrap wrap-anywhere">{message.text}</p>
          )}
        </li>
      ))}
    </ul>
  );
}
