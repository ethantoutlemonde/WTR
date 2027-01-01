import type { Server, Socket } from "socket.io";
import { z } from "zod";
import { recordRoomMessage, sendDashboardToAdmins } from "../dashboard/dashboard.js";
import { prisma } from "../db.js";
import { NotificationType, type Prisma, type User } from "../generated/prisma/client.js";
import { createNotification } from "../notifications/createNotification.js";
import { handleSocketEvent, RefusedActionError } from "./handleSocketEvent.js";
import { getRecallRefusalReason } from "./recallRules.js";
import { getActiveMembership, getRoomChannelName, getUserChannelName } from "./roomAccess.js";

const sendMessageSchema = z.object({
  roomId: z.string(),
  // large pour 2000 caracteres chiffres en base64
  ciphertext: z.string().min(1).max(10_000),
  nonce: z.string().min(1).max(50),
});

const readMessagesSchema = z.object({
  roomId: z.string(),
  messageIds: z.array(z.string()).max(500),
});

const recallMessageSchema = z.object({ messageId: z.string() });
const typingSchema = z.object({ roomId: z.string() });

export const messageDetailsToInclude = {
  sender: { select: { username: true } },
  reads: { select: { user: { select: { username: true } } }, orderBy: { readAt: "asc" } },
} as const;
type MessageWithDetails = Prisma.MessageGetPayload<{ include: typeof messageDetailsToInclude }>;

// meme format pour le direct et l'historique
export function toClientMessage({ sender, reads, ...message }: MessageWithDetails) {
  return { ...message, senderName: sender.username, readerNames: reads.map((read) => read.user.username) };
}

// tous les membres sauf l'auteur
async function notifyNewMessage(roomId: string, roomName: string | null, sender: User) {
  const memberships = await prisma.roomMembership.findMany({
    where: { roomId, bannedAt: null, userId: { not: sender.id } },
    select: { userId: true },
  });
  const payload = { roomId, roomName, senderName: sender.username };
  await Promise.all(
    memberships.map((membership) => createNotification(membership.userId, NotificationType.NEW_MESSAGE, payload)),
  );
}

export function registerMessageEvents(io: Server, socket: Socket) {
  const currentUser: User = socket.data.user;
  const typingRoomIds = new Set<string>();

  // rien en base. Pas dans le salon (inconnu ou exclu) : on ignore
  function relayTyping(roomId: string, isTyping: boolean) {
    const roomChannelName = getRoomChannelName(roomId);
    if (!socket.rooms.has(roomChannelName)) {
      return;
    }
    if (isTyping) {
      typingRoomIds.add(roomId);
    } else {
      typingRoomIds.delete(roomId);
    }
    // except : mes autres onglets ont pas besoin de savoir que j'ecris
    socket
      .to(roomChannelName)
      .except(getUserChannelName(currentUser.id))
      .emit("typing:update", { roomId, userId: currentUser.id, isTyping });
  }

  handleSocketEvent(socket, "typing:start", typingSchema, ({ roomId }) => relayTyping(roomId, true));
  handleSocketEvent(socket, "typing:stop", typingSchema, ({ roomId }) => relayTyping(roomId, false));
  // onglet ferme en pleine frappe : le navigateur a pas le temps de dire stop
  socket.on("disconnecting", () => typingRoomIds.forEach((roomId) => relayTyping(roomId, false)));

  handleSocketEvent(socket, "message:send", sendMessageSchema, async ({ roomId, ciphertext, nonce }) => {
    // reverifie a chaque envoi : on peut avoir ete exclu entre temps
    const { room } = await getActiveMembership(roomId, currentUser.id);

    const message = await prisma.message.create({
      data: { roomId, senderId: currentUser.id, ciphertext, nonce },
      include: messageDetailsToInclude,
    });
    const clientMessage = toClientMessage(message);
    io.to(getRoomChannelName(roomId)).emit("message:new", clientMessage);
    recordRoomMessage(roomId);
    sendDashboardToAdmins();
    // pas de await : l'auteur attend pas apres les notifs des autres
    notifyNewMessage(roomId, room.name, currentUser).catch((error) => console.error("[notification]", error));

    return clientMessage;
  });

  handleSocketEvent(socket, "message:read", readMessagesSchema, async ({ roomId, messageIds }) => {
    await getActiveMembership(roomId, currentUser.id);

    // que les messages de ce salon, ecrits par un autre et pas rappeles
    const readableMessages = await prisma.message.findMany({
      where: { id: { in: messageIds }, roomId, senderId: { not: currentUser.id }, recalledAt: null },
      select: { id: true },
    });
    // renvoie que les lignes vraiment creees
    const newReads = await prisma.messageRead.createManyAndReturn({
      data: readableMessages.map((message) => ({ messageId: message.id, userId: currentUser.id })),
      skipDuplicates: true,
    });

    const readMessageIds = newReads.map((read) => read.messageId);
    if (readMessageIds.length) {
      io.to(getRoomChannelName(roomId)).emit("message:read", {
        roomId,
        messageIds: readMessageIds,
        readerName: currentUser.username,
      });
    }
    return readMessageIds;
  });

  handleSocketEvent(socket, "message:recall", recallMessageSchema, async ({ messageId }) => {
    const message = await prisma.message.findUnique({ where: { id: messageId }, include: messageDetailsToInclude });
    if (!message) {
      throw new RefusedActionError("Message introuvable");
    }
    await getActiveMembership(message.roomId, currentUser.id);

    // c'est le serveur qui decide, jamais le navigateur
    const refusalReason = getRecallRefusalReason(message, currentUser.id, new Date());
    if (refusalReason) {
      throw new RefusedActionError(refusalReason);
    }

    // le chiffre est efface : meme en base il reste plus rien a lire
    await prisma.message.update({ where: { id: messageId }, data: { recalledAt: new Date(), ciphertext: "" } });
    io.to(getRoomChannelName(message.roomId)).emit("message:recalled", { roomId: message.roomId, messageId });
  });
}
