import type { UserNotification } from "@/lib/types";

// une phrase par type, pour la cloche et les toasts
export function getNotificationText({ type, payload }: UserNotification) {
  switch (type) {
    case "NEW_MESSAGE":
      // pas de nom = conversation privee
      return payload.roomName
        ? `${payload.senderName} a écrit dans ${payload.roomName}`
        : `Message privé de ${payload.senderName}`;
    case "ROOM_INVITATION":
      return `${payload.inviterName} t'a invité dans ${payload.roomName}`;
    case "ROOM_EXCLUSION":
      return `Tu as été exclu de ${payload.roomName}`;
    case "NEW_LOGIN":
      return "Nouvelle connexion à ton compte";
  }
}
