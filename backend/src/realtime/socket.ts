import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { config } from "../config.js";
import { sendDashboardToAdmins } from "../dashboard/dashboard.js";
import type { User } from "../generated/prisma/client.js";
import { findCurrentUser } from "../middlewares/auth.js";
import { HttpError } from "../middlewares/error.js";
import { registerMessageEvents } from "./messageEvents.js";
import { registerModerationEvents } from "./moderationEvents.js";
import { addUserSocket, removeUserSocket, sendPresenceToUserRooms } from "./presence.js";
import { getUserChannelName } from "./roomAccess.js";
import { joinActiveRooms, registerRoomEvents } from "./roomEvents.js";

export function createSocketServer(httpServer: HttpServer) {
  // socket.io starts with long polling by default, which the project forbids.
  const io = new Server(httpServer, {
    transports: ["websocket"],
    cors: config.cors,
    // 1 Mo par defaut, au dela la connexion saute sans explication. Marge pour les images de 4 Mo
    maxHttpBufferSize: 5 * 1024 * 1024,
  });

  io.use(async (socket, next) => {
    try {
      // meme controle que le http : cookie valide et compte toujours en base
      socket.data.user = await findCurrentUser(socket.request.headers.cookie);
      next();
    } catch (error) {
      // un refus normal on s'en fiche, mais pas une base en panne
      if (!(error instanceof HttpError)) {
        console.error("[ws] auth", error);
      }
      next(new Error("Connexion requise"));
    }
  });

  io.on("connection", (socket) => {
    const currentUser: User = socket.data.user;
    // pour viser tous les onglets d'une meme personne
    socket.join(getUserChannelName(currentUser.id));
    console.log(`[ws] connected ${socket.id} (${currentUser.username})`);
    const isFirstSocket = addUserSocket(currentUser.id, socket.id);
    socket.on("disconnect", (reason) => {
      console.log(`[ws] disconnected ${socket.id} (${reason})`);
      if (removeUserSocket(currentUser.id, socket.id)) {
        sendPresenceToUserRooms(io, currentUser.id);
        sendDashboardToAdmins();
      }
    });
    registerRoomEvents(io, socket);
    registerMessageEvents(io, socket);
    registerModerationEvents(io, socket);

    // apres tous les socket.on et sans await avant, sinon on perd les 1ers messages
    joinActiveRooms(socket, currentUser.id)
      .then(() => {
        if (isFirstSocket) {
          sendDashboardToAdmins();
          return sendPresenceToUserRooms(io, currentUser.id);
        }
      })
      .catch((error) => console.error("[ws] join rooms", error));
  });

  return io;
}
