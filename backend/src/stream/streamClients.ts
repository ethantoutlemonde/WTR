import type { Response } from "express";
import { Role, type User } from "../generated/prisma/client.js";

const PING_INTERVAL_IN_MILLISECONDS = 25_000;

type StreamClient = { user: User; response: Response };

// les flux ouverts en ce moment, un par onglet
const streamClients = new Set<StreamClient>();

export function addStreamClient(user: User, response: Response) {
  // parti pendant la verif du cookie : "close" arrivera plus
  if (response.closed) {
    return;
  }
  const streamClient = { user, response };
  streamClients.add(streamClient);
  console.log(`[sse] connected ${user.username} (${streamClients.size} open)`);

  // un commentaire de temps en temps, sinon les proxys coupent la connexion
  const pingTimer = setInterval(() => response.write(": ping\n\n"), PING_INTERVAL_IN_MILLISECONDS);

  response.on("close", () => {
    clearInterval(pingTimer);
    streamClients.delete(streamClient);
    console.log(`[sse] disconnected ${user.username} (${streamClients.size} open)`);
  });
}

// pour un seul flux, par ex ce qu'on envoie a l'ouverture
export function sendToStream(response: Response, eventName: string, data: unknown) {
  response.write(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`);
}

function sendToClients(isRecipient: (user: User) => boolean, eventName: string, data: unknown) {
  for (const { user, response } of streamClients) {
    if (isRecipient(user)) {
      sendToStream(response, eventName, data);
    }
  }
}

export function sendToUser(userId: string, eventName: string, data: unknown) {
  sendToClients((user) => user.id === userId, eventName, data);
}

export function sendToEveryone(eventName: string, data: unknown) {
  sendToClients(() => true, eventName, data);
}

export function hasAdminStream() {
  return [...streamClients].some(({ user }) => user.role === Role.ADMIN);
}

export function sendToAdmins(eventName: string, data: unknown) {
  sendToClients((user) => user.role === Role.ADMIN, eventName, data);
}
