"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getNotificationText } from "@/lib/notificationText";
import type { UserNotification } from "@/lib/types";
import { useStream } from "@/providers/StreamProvider";

const TOAST_DURATION_IN_MILLISECONDS = 5000;

type ToastProps = { notification: UserNotification; removeToast: (notificationId: string) => void };

function Toast({ notification, removeToast }: ToastProps) {
  const pathname = usePathname();
  // decide a l'arrivee : changer de page apres ne change rien
  const [isAlreadyOnScreen] = useState(
    () => pathname === `/rooms/${notification.payload.roomId}` && document.hasFocus(),
  );

  useEffect(() => {
    const timer = setTimeout(
      () => removeToast(notification.id),
      isAlreadyOnScreen ? 0 : TOAST_DURATION_IN_MILLISECONDS,
    );
    return () => clearTimeout(timer);
  }, [notification.id, isAlreadyOnScreen, removeToast]);

  if (isAlreadyOnScreen) {
    return null;
  }
  return (
    <li className="rounded border border-accent bg-surface px-4 py-3 text-sm shadow-lg">
      {getNotificationText(notification)}
    </li>
  );
}

export default function NotificationToasts() {
  const { toastNotifications, removeToast } = useStream();

  return (
    // pointer-events-none : un toast bloque jamais un clic sur la page
    <ul aria-live="polite" className="pointer-events-none fixed right-4 top-20 z-20 flex w-72 flex-col gap-2">
      {toastNotifications.map((notification) => (
        <Toast key={notification.id} notification={notification} removeToast={removeToast} />
      ))}
    </ul>
  );
}
