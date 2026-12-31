import type { Socket } from "socket.io";
import type { z } from "zod";

// refus normal (droits, regle metier) : son message est montre a l'utilisateur
export class RefusedActionError extends Error {}

type SocketResponse = { ok: true; data: unknown } | { ok: false; reason: string };

// tous les evenements passent par ici
export function handleSocketEvent<Schema extends z.ZodType>(
  socket: Socket,
  eventName: string,
  schema: Schema,
  handler: (payload: z.infer<Schema>) => unknown,
) {
  socket.on(eventName, async (...eventArguments: unknown[]) => {
    // certains evenements ont pas de contenu ou pas de reponse (typing)
    const lastArgument = eventArguments.at(-1);
    const sendResponse = typeof lastArgument === "function" ? (lastArgument as (response: SocketResponse) => void) : null;
    const payload = typeof eventArguments[0] === "function" ? undefined : eventArguments[0];

    try {
      const data = await handler(schema.parse(payload));
      sendResponse?.({ ok: true, data });
    } catch (error) {
      if (error instanceof RefusedActionError) {
        sendResponse?.({ ok: false, reason: error.message });
        return;
      }
      console.error(`[ws] ${eventName}`, error);
      sendResponse?.({ ok: false, reason: "Une erreur est survenue" });
    }
  });
}
