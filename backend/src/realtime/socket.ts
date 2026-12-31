import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { config } from "../config.js";

export function createSocketServer(httpServer: HttpServer) {
  // socket.io starts with long polling by default, which the project forbids.
  const io = new Server(httpServer, {
    transports: ["websocket"],
    cors: config.cors,
  });

  io.on("connection", (socket) => {
    console.log(`[ws] connected ${socket.id}`);
    socket.on("disconnect", (reason) => {
      console.log(`[ws] disconnected ${socket.id} (${reason})`);
    });
  });

  return io;
}
