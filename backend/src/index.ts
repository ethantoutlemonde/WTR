import { createServer } from "node:http";
import { app } from "./app.js";
import { config } from "./config.js";
import { prisma } from "./db.js";
import { createSocketServer } from "./realtime/socket.js";

const httpServer = createServer(app);
const io = createSocketServer(httpServer);

httpServer.listen(config.port, () => {
  console.log(`Backend listening on http://localhost:${config.port}`);
});

async function shutdown() {
  io.close();
  httpServer.closeAllConnections();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
