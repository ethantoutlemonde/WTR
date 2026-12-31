import type { Server, Socket } from "socket.io";
import { z } from "zod";
import { prisma } from "../db.js";
import type { Prisma, User } from "../generated/prisma/client.js";
import { handleSocketEvent } from "./handleSocketEvent.js";
import { getActiveMembership, getRoomChannelName } from "./roomAccess.js";

const sendMessageSchema = z.object({
  roomId: z.string(),
  // large pour 2000 caracteres chiffres en base64
  ciphertext: z.string().min(1).max(10_000),
  nonce: z.string().min(1).max(50),
});

export const messageDetailsToInclude = { sender: { select: { username: true } } } as const;
type MessageWithSender = Prisma.MessageGetPayload<{ include: typeof messageDetailsToInclude }>;

// meme format pour le direct et l'historique
export function toClientMessage({ sender, ...message }: MessageWithSender) {
  return { ...message, senderName: sender.username };
}

export function registerMessageEvents(io: Server, socket: Socket) {
  const currentUser: User = socket.data.user;

  handleSocketEvent(socket, "message:send", sendMessageSchema, async ({ roomId, ciphertext, nonce }) => {
    // reverifie a chaque envoi : on peut avoir ete exclu entre temps
    await getActiveMembership(roomId, currentUser.id);

    const message = await prisma.message.create({
      data: { roomId, senderId: currentUser.id, ciphertext, nonce },
      include: messageDetailsToInclude,
    });
    const clientMessage = toClientMessage(message);
    io.to(getRoomChannelName(roomId)).emit("message:new", clientMessage);

    return clientMessage;
  });
}
