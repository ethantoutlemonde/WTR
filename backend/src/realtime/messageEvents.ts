import type { Server, Socket } from "socket.io";
import { z } from "zod";
import { recordRoomMessage, sendDashboardToAdmins } from "../dashboard/dashboard.js";
import { prisma } from "../db.js";
import { NotificationType, type Prisma, type User } from "../generated/prisma/client.js";
import { createNotification } from "../notifications/createNotification.js";
import { handleSocketEvent, RefusedActionError } from "./handleSocketEvent.js";
import { getRecallRefusalReason } from "./recallRules.js";
import { getActiveMembership, getRoomChannelName, getUserChannelName } from "./roomAccess.js";

// 16 octets de plus : la signature ajoutee par AES-GCM
const MAXIMUM_IMAGE_CIPHERTEXT_BYTES = 4 * 1024 * 1024 + 16;

const sendMessageSchema = z.object({
  roomId: z.string(),
  // large pour 2000 caracteres chiffres en base64
  ciphertext: z.string().min(1).max(10_000),
  nonce: z.string().min(1).max(50),
  image: z.object({ ciphertext: z.instanceof(Buffer), nonce: z.string().min(1).max(50) }).optional(),
});

const readMessagesSchema = z.object({
  roomId: z.string(),
  messageIds: z.array(z.string()).max(500),
});

const recallMessageSchema = z.object({ messageId: z.string() });
const getImageSchema = z.object({ messageId: z.string() });
const typingSchema = z.object({ roomId: z.string() });

// jamais les octets de l'image avec le message, sinon l'historique pese des centaines de Mo
export const messageQueryOptions = {
  include: {
    sender: { select: { username: true } },
    reads: { select: { user: { select: { username: true } } }, orderBy: { readAt: "asc" } },
  },
  omit: { imageCiphertext: true },
} as const;
type MessageWithDetails = Prisma.MessageGetPayload<typeof messageQueryOptions>;

// meme format pour le direct et l'historique
export function toClientMessage({ sender, reads, imageNonce, ...message }: MessageWithDetails) {
  return {
    ...message,
    hasImage: imageNonce !== null,
    senderName: sender.username,
    readerNames: reads.map((read) => read.user.username),
  };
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

  handleSocketEvent(socket, "message:send", sendMessageSchema, async ({ roomId, ciphertext, nonce, image }) => {
    // reverifie a chaque envoi : on peut avoir ete exclu entre temps
    const { room } = await getActiveMembership(roomId, currentUser.id);
    // verifie ici et pas dans le schema, pour donner le motif
    if (image && image.ciphertext.length > MAXIMUM_IMAGE_CIPHERTEXT_BYTES) {
      throw new RefusedActionError("L'image dépasse 4 Mo");
    }

    const message = await prisma.message.create({
      data: {
        roomId,
        senderId: currentUser.id,
        ciphertext,
        nonce,
        imageCiphertext: image && new Uint8Array(image.ciphertext),
        imageNonce: image?.nonce,
      },
      ...messageQueryOptions,
    });
    const clientMessage = toClientMessage(message);
    io.to(getRoomChannelName(roomId)).emit("message:new", clientMessage);
    recordRoomMessage(roomId);
    sendDashboardToAdmins();
    // pas de await : l'auteur attend pas apres les notifs des autres
    notifyNewMessage(roomId, room.name, currentUser).catch((error) => console.error("[notification]", error));

    return clientMessage;
  });

  handleSocketEvent(socket, "image:get", getImageSchema, async ({ messageId }) => {
    const message = await prisma.message.findUnique({ where: { id: messageId } });
    if (!message) {
      throw new RefusedActionError("Message introuvable");
    }
    await getActiveMembership(message.roomId, currentUser.id);
    if (!message.imageCiphertext) {
      throw new RefusedActionError("Image introuvable");
    }
    return { ciphertext: message.imageCiphertext, nonce: message.imageNonce };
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
    const message = await prisma.message.findUnique({ where: { id: messageId }, ...messageQueryOptions });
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
    await prisma.message.update({
      where: { id: messageId },
      data: { recalledAt: new Date(), ciphertext: "", imageCiphertext: null, imageNonce: null },
    });
    io.to(getRoomChannelName(message.roomId)).emit("message:recalled", { roomId: message.roomId, messageId });
  });
}
