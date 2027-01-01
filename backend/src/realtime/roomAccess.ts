import { prisma } from "../db.js";
import { RefusedActionError } from "./handleSocketEvent.js";

// tous les onglets d'une personne
export function getUserChannelName(userId: string) {
  return `user:${userId}`;
}

// tous les membres connectes d'un salon
export function getRoomChannelName(roomId: string) {
  return `room:${roomId}`;
}

// les 2 ids tries : meme cle peu importe qui ouvre la conversation privee
export function getDirectKey(userIds: string[]) {
  return [...userIds].sort().join(":");
}

// a appeler avant toute action dans un salon
export async function getActiveMembership(roomId: string, userId: string) {
  const membership = await prisma.roomMembership.findUnique({
    where: { roomId_userId: { roomId, userId } },
    include: { room: true },
  });
  if (!membership || membership.bannedAt) {
    throw new RefusedActionError("Tu n'as pas accès à ce salon");
  }
  return membership;
}
