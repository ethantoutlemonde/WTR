import type { UserNotification } from "@/lib/types";

// une phrase par type, pour la cloche et les toasts
export function getNotificationText({ type, payload }: UserNotification) {
  // pas de nom = conversation privee
  const roomName = payload.roomName ?? "une conversation privée";

  switch (type) {
    case "NEW_MESSAGE":
      return `Nouveau message de ${payload.senderName} dans ${roomName}`;
    case "ROOM_INVITATION":
      return `${payload.inviterName} t'a invité dans ${roomName}`;
    case "ROOM_EXCLUSION":
      return `Tu as été exclu de ${roomName}`;
    case "NEW_LOGIN":
      return "Nouvelle connexion à ton compte";
  }
}
