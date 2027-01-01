"use client";

import Link from "next/link";
import { useState } from "react";
import Button from "@/components/Button";
import { sendApiRequest } from "@/lib/api";
import { getNotificationText } from "@/lib/notificationText";
import type { UserNotification } from "@/lib/types";
import { useStream } from "@/providers/StreamProvider";

function formatNotificationDate(createdAt: string) {
  return new Date(createdAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}

// le salon a ouvrir au clic. Exclu : y'a plus rien a ouvrir
function getNotificationRoomLink({ type, payload }: UserNotification) {
  return payload.roomId && type !== "ROOM_EXCLUSION" ? `/rooms/${payload.roomId}` : null;
}

export default function NotificationBell() {
  const { notifications } = useStream();
  const [isOpen, setIsOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const unreadCount = notifications?.filter((notification) => !notification.readAt).length ?? 0;

  async function markAllAsRead() {
    setErrorMessage("");
    try {
      // la liste a jour revient par le flux
      await sendApiRequest("/api/notifications/read", { method: "POST" });
    } catch (error) {
      setErrorMessage((error as Error).message);
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen(!isOpen)}
        className="flex cursor-pointer items-center gap-2 hover:text-accent"
      >
        Notifications
        {unreadCount > 0 && (
          <span data-unread-count className="rounded-full bg-accent px-2 text-sm font-semibold text-background">
            {unreadCount}
          </span>
        )}
      </button>
      {isOpen && (
        <div className="absolute right-0 top-full z-10 mt-2 flex max-h-96 w-80 flex-col gap-2 overflow-y-auto rounded border border-border bg-surface p-3">
          {unreadCount > 0 && <Button onClick={markAllAsRead}>Tout marquer comme lu</Button>}
          {errorMessage && <p className="text-sm text-danger">{errorMessage}</p>}
          {!notifications && <p className="text-sm">Chargement...</p>}
          {notifications?.length === 0 && <p className="text-sm">Aucune notification.</p>}
          <ul className="flex flex-col gap-2">
            {notifications?.map((notification) => {
              const roomLink = getNotificationRoomLink(notification);
              const content = (
                <>
                  <span className={notification.readAt ? "opacity-50" : "font-semibold"}>
                    {getNotificationText(notification)}
                  </span>
                  <span className="text-xs opacity-50">{formatNotificationDate(notification.createdAt)}</span>
                </>
              );
              const className = "flex flex-col rounded border border-border px-3 py-2 text-sm";
              return (
                <li key={notification.id}>
                  {roomLink ? (
                    <Link href={roomLink} onClick={() => setIsOpen(false)} className={`${className} hover:border-accent`}>
                      {content}
                    </Link>
                  ) : (
                    <div className={className}>{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
