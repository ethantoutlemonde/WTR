import { Router } from "express";
import { prisma } from "../db.js";
import type { User } from "../generated/prisma/client.js";
import { requireUser } from "../middlewares/auth.js";
import { sendToUser } from "../stream/streamClients.js";
import { findLatestNotifications } from "./createNotification.js";

export const notificationsRouter = Router();

notificationsRouter.post("/read", requireUser, async (_req, res) => {
  const currentUser: User = res.locals.currentUser;
  await prisma.notification.updateMany({
    where: { userId: currentUser.id, readAt: null },
    data: { readAt: new Date() },
  });
  // tous mes onglets se mettent a jour d'un coup
  sendToUser(currentUser.id, "notification:list", await findLatestNotifications(currentUser.id));
  res.status(204).end();
});
