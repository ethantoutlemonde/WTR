import { prisma } from "../db.js";
import { RoomType } from "../generated/prisma/client.js";
import { countOnlineUsers, isUserOnline } from "../realtime/presence.js";
import { sendToAdmins } from "../stream/streamClients.js";

// que des metadonnees : le serveur peut de toute facon rien lire
export async function getDashboard() {
  const rooms = await prisma.room.findMany({
    where: { type: RoomType.GROUP },
    orderBy: { createdAt: "asc" },
    include: {
      memberships: { include: { user: { select: { id: true, username: true, role: true } } } },
      _count: { select: { messages: true } },
    },
  });

  return {
    connectedUserCount: countOnlineUsers(),
    rooms: rooms.map((room) => ({
      id: room.id,
      name: room.name,
      messageCount: room._count.messages,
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
