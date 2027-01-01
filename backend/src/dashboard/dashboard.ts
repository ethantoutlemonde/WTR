import { prisma } from "../db.js";
import { RoomType } from "../generated/prisma/client.js";
import { countOnlineUsers, isUserOnline } from "../realtime/presence.js";
import { hasAdminStream, sendToAdmins } from "../stream/streamClients.js";

const ACTIVITY_WINDOW_IN_MILLISECONDS = 60_000;
const REFRESH_INTERVAL_IN_MILLISECONDS = 10_000;

// en memoire : l'heure des messages de la derniere minute, par salon
const messageTimesByRoomId = new Map<string, number[]>();

function getRecentMessageTimes(roomId: string) {
  const oldestKeptTime = Date.now() - ACTIVITY_WINDOW_IN_MILLISECONDS;
  return (messageTimesByRoomId.get(roomId) ?? []).filter((messageTime) => messageTime > oldestKeptTime);
}

export function recordRoomMessage(roomId: string) {
  messageTimesByRoomId.set(roomId, [...getRecentMessageTimes(roomId), Date.now()]);
}

// que des metadonnees : le serveur peut de toute facon rien lire
export async function getDashboard() {
  const rooms = await prisma.room.findMany({
    where: { type: RoomType.GROUP },
    orderBy: { createdAt: "asc" },
    include: {
      memberships: {
        include: { user: { select: { id: true, username: true, role: true } } },
        orderBy: { user: { username: "asc" } },
      },
      _count: { select: { messages: true } },
    },
  });

  return {
    connectedUserCount: countOnlineUsers(),
    rooms: rooms.map((room) => ({
      id: room.id,
      name: room.name,
      messageCount: room._count.messages,
      messagesPerMinute: getRecentMessageTimes(room.id).length,
      members: room.memberships.map(({ user, bannedAt }) => ({
        ...user,
        isOnline: isUserOnline(user.id),
        isBanned: bannedAt !== null,
      })),
    })),
  };
}

let previousSending = Promise.resolve();

// les envois a la queue leu leu, sinon un vieil etat peut arriver apres un recent
export function sendDashboardToAdmins() {
  previousSending = previousSending
    .then(async () => sendToAdmins("dashboard", await getDashboard()))
    // une erreur ici doit rien casser, ni bloquer les envois suivants
    .catch((error) => console.error("[dashboard]", error));
}

let refreshTimer: ReturnType<typeof setInterval> | undefined;

// le compteur par minute doit redescendre meme quand il se passe rien, mais que si un admin regarde
export function updateDashboardRefresh() {
  if (hasAdminStream() && !refreshTimer) {
    refreshTimer = setInterval(sendDashboardToAdmins, REFRESH_INTERVAL_IN_MILLISECONDS);
    console.log("[dashboard] refresh started");
  } else if (!hasAdminStream() && refreshTimer) {
    clearInterval(refreshTimer);
    refreshTimer = undefined;
    console.log("[dashboard] refresh stopped");
  }
}
