import { Router } from "express";
import { sendDashboardToAdmins, updateDashboardRefresh } from "../dashboard/dashboard.js";
import { Role, type User } from "../generated/prisma/client.js";
import { requireUser } from "../middlewares/auth.js";
import { findLatestNews } from "../news/routes.js";
import { findLatestNotifications } from "../notifications/createNotification.js";
import { addStreamClient, sendToStream } from "./streamClients.js";

export const streamRouter = Router();

// flux SSE : la reponse reste ouverte et le serveur pousse dedans
streamRouter.get("/", requireUser, async (_req, res) => {
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" });
  res.flushHeaders();
  const currentUser: User = res.locals.currentUser;
  addStreamClient(currentUser, res);
  // apres l'ajout, pour rien rater de ce qui sera publie ensuite
  sendToStream(res, "news:list", await findLatestNews());
  sendToStream(res, "notification:list", await findLatestNotifications(currentUser.id));
  if (currentUser.role === Role.ADMIN) {
    sendDashboardToAdmins();
    updateDashboardRefresh();
    // apres celui de addStreamClient, donc le flux est deja retire de la liste
    res.on("close", updateDashboardRefresh);
  }
});
