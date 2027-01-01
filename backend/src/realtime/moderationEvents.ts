import type { Server, Socket } from "socket.io";
import { z } from "zod";
import { sendDashboardToAdmins } from "../dashboard/dashboard.js";
import { prisma } from "../db.js";
import { NotificationType, Role, RoomType, type User } from "../generated/prisma/client.js";
import { createNotification } from "../notifications/createNotification.js";
import { handleSocketEvent, RefusedActionError } from "./handleSocketEvent.js";
import { sendPresenceUpdate } from "./presence.js";
import { getRoomChannelName, getUserChannelName } from "./roomAccess.js";

const banMemberSchema = z.object({ roomId: z.string(), userId: z.string() });

export function registerModerationEvents(io: Server, socket: Socket) {
  const currentUser: User = socket.data.user;

  handleSocketEvent(socket, "member:ban", banMemberSchema, async ({ roomId, userId }) => {
    // verifie ici : le bouton cache cote front protege rien
    if (currentUser.role !== Role.ADMIN) {
      throw new RefusedActionError("Réservé aux administrateurs");
    }

    // pas besoin que l'admin soit membre du salon
    const membership = await prisma.roomMembership.findUnique({
      where: { roomId_userId: { roomId, userId } },
      include: { room: true, user: true },
    });
    if (!membership) {
      throw new RefusedActionError("Cette personne n'est pas membre du salon");
    }
    if (membership.room.type !== RoomType.GROUP) {
      throw new RefusedActionError("Pas d'exclusion dans une conversation privée");
    }
    if (membership.user.role === Role.ADMIN) {
      throw new RefusedActionError("Impossible d'exclure un administrateur");
    }
    if (membership.bannedAt) {
      throw new RefusedActionError("Cette personne est déjà exclue");
    }

    await prisma.roomMembership.update({ where: { id: membership.id }, data: { bannedAt: new Date() } });

    const roomChannelName = getRoomChannelName(roomId);
    // dans cet ordre : une fois sorti du salon, l'exclu recevrait plus l'info
    io.to(roomChannelName).emit("member:banned", { roomId, userId });
    io.in(getUserChannelName(userId)).socketsLeave(roomChannelName);

    await createNotification(userId, NotificationType.ROOM_EXCLUSION, { roomId, roomName: membership.room.name });
    await sendPresenceUpdate(io, roomId);
    sendDashboardToAdmins();
  });
}
