import cors from "cors";
import express from "express";
import { authRouter } from "./auth/routes.js";
import { config } from "./config.js";
import { prisma } from "./db.js";
import { errorHandler, notFound } from "./middlewares/error.js";
import { newsRouter } from "./news/routes.js";
import { notificationsRouter } from "./notifications/routes.js";
import { streamRouter } from "./stream/routes.js";

export const app = express();

// sinon derriere Caddy tout le monde partage la meme ip
app.set("trust proxy", 1);

app.use(cors(config.cors));
app.use(express.json());

app.get("/api/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: "ok" });
});

app.use("/api/auth", authRouter);
app.use("/api/news", newsRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/stream", streamRouter);

app.use(notFound);
app.use(errorHandler);
