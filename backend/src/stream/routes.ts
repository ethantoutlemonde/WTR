import { Router } from "express";
import { requireUser } from "../middlewares/auth.js";
import { addStreamClient } from "./streamClients.js";

export const streamRouter = Router();

// flux SSE : la reponse reste ouverte et le serveur pousse dedans
streamRouter.get("/", requireUser, (_req, res) => {
  res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" });
  res.flushHeaders();
  addStreamClient(res.locals.currentUser, res);
});
