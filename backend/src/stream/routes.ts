import { Router } from "express";
import { requireUser } from "../middlewares/auth.js";
import { findLatestNews } from "../news/routes.js";
import { addStreamClient, sendToStream } from "./streamClients.js";

export const streamRouter = Router();

// flux SSE : la reponse reste ouverte et le serveur pousse dedans
streamRouter.get("/", requireUser, async (_req, res) => {
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" });
  res.flushHeaders();
  addStreamClient(res.locals.currentUser, res);
  // apres l'ajout : une actu publiee pendant la requete arrive quand meme par news:new
  sendToStream(res, "news:list", await findLatestNews());
});
