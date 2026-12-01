import { createServer } from "node:http";
import express from "express";
import cors from "cors";
import { Server } from "socket.io";
import { config } from "./config.js";
import { prisma } from "./db.js";

const app = express();
app.use(cors({ origin: config.corsOrigin, credentials: true }));
app.use(express.json());

app.get("/api/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: "ok" });
});

const httpServer = createServer(app);

// WebSocket only: the project rules forbid polling / long polling,
// and socket.io starts with HTTP long polling by default.
const io = new Server(httpServer, {
  transports: ["websocket"],
  cors: { origin: config.corsOrigin, credentials: true },
});

io.on("connection", (socket) => {
  console.log(`[ws] connected ${socket.id}`);
  socket.on("disconnect", (reason) => {
    console.log(`[ws] disconnected ${socket.id} (${reason})`);
  });
});

httpServer.listen(config.port, () => {
  console.log(`Backend listening on http://localhost:${config.port}`);
});

async function shutdown() {
  io.close();
  httpServer.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
