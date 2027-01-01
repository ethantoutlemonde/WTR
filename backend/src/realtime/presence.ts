import type { Server } from "socket.io";
import { prisma } from "../db.js";
import { getRoomChannelName } from "./roomAccess.js";

// en memoire : id utilisateur vers ses sockets (un par onglet)
const socketIdsByUserId = new Map<string, Set<string>>();

// true si c'est son premier socket, donc il vient d'arriver
export function addUserSocket(userId: string, socketId: string) {
  const socketIds = socketIdsByUserId.get(userId) ?? new Set<string>();
  socketIdsByUserId.set(userId, socketIds.add(socketId));
  return socketIds.size === 1;
}

// true si c'etait son dernier socket, donc il est parti
export function removeUserSocket(userId: string, socketId: string) {
  const socketIds = socketIdsByUserId.get(userId);
  socketIds?.delete(socketId);
  if (socketIds?.size) {
    return false;
  }
  socketIdsByUserId.delete(userId);
  return true;
}

export function isUserOnline(userId: string) {
  return socketIdsByUserId.has(userId);
}

export function filterOnlineUserIds(userIds: string[]) {
  return userIds.filter(isUserOnline);
}

export function countOnlineUsers() {
  return socketIdsByUserId.size;
}

// les erreurs restent ici : la presence doit pas faire echouer une invitation
export async function sendPresenceUpdate(io: Server, roomId: string) {
  try {
    const memberships = await prisma.roomMembership.findMany({
      where: { roomId, bannedAt: null },
      select: { userId: true },
    });
    const onlineUserIds = filterOnlineUserIds(memberships.map((membership) => membership.userId));
    io.to(getRoomChannelName(roomId)).emit("presence:update", { roomId, onlineUserIds });
  } catch (error) {
    console.error("[ws] presence", error);
  }
}

export async function sendPresenceToUserRooms(io: Server, userId: string) {
  try {
    const memberships = await prisma.roomMembership.findMany({
      where: { userId, bannedAt: null },
      select: { roomId: true },
    });
    await Promise.all(memberships.map((membership) => sendPresenceUpdate(io, membership.roomId)));
  } catch (error) {
    console.error("[ws] presence", error);
  }
}
