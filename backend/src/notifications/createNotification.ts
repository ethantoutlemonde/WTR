import { prisma } from "../db.js";
import type { NotificationType, Prisma } from "../generated/prisma/client.js";
import { sendToUser } from "../stream/streamClients.js";

const LATEST_NOTIFICATIONS_LENGTH = 20;

// seul endroit qui cree une notification. Une erreur reste ici : l'action d'origine doit passer
export async function createNotification(userId: string, type: NotificationType, payload: Prisma.InputJsonObject) {
  try {
    const notification = await prisma.notification.create({ data: { userId, type, payload } });
    sendToUser(userId, "notification:new", notification);
  } catch (error) {
    console.error("[notification]", error);
  }
}

export function findLatestNotifications(userId: string) {
  return prisma.notification.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: LATEST_NOTIFICATIONS_LENGTH,
  });
}
