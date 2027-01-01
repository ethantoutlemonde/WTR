"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { API_URL } from "@/lib/api";

const ACKNOWLEDGEMENT_TIMEOUT_IN_MILLISECONDS = 5000;
// une image de 4 Mo met bien plus longtemps qu'un texte
export const IMAGE_TIMEOUT_IN_MILLISECONDS = 60_000;
const RETRY_DELAY_IN_MILLISECONDS = 3000;

type SocketResponse<ResponseData> = { ok: true; data: ResponseData } | { ok: false; reason: string };
type SocketContextValue = {
  socket: Socket;
  isConnectionLost: boolean;
  sendSocketEvent: <ResponseData>(
    eventName: string,
    payload?: unknown,
    timeoutInMilliseconds?: number,
  ) => Promise<ResponseData>;
};

const SocketContext = createContext<SocketContextValue | null>(null);

export function useSocket() {
  const socketContext = useContext(SocketContext);
  if (!socketContext) {
    throw new Error("useSocket doit etre utilise sous SocketProvider");
  }
  return socketContext;
}

export default function SocketProvider({ children }: { children: ReactNode }) {
  // autoConnect false : les enfants branchent leurs ecouteurs avant la connexion
  const [socket] = useState(() =>
    io(API_URL, { transports: ["websocket"], withCredentials: true, autoConnect: false }),
  );
  const [isConnectionLost, setIsConnectionLost] = useState(false);

  useEffect(() => {
    let retryTimer: ReturnType<typeof setTimeout>;

    function handleConnect() {
      setIsConnectionLost(false);
    }
    function handleConnectionLost() {
      setIsConnectionLost(true);
      // socket.io retente tout seul, sauf quand c'est le serveur qui refuse ou coupe
      if (!socket.active) {
        retryTimer = setTimeout(() => socket.connect(), RETRY_DELAY_IN_MILLISECONDS);
      }
    }

    socket.on("connect", handleConnect);
    socket.on("connect_error", handleConnectionLost);
    socket.on("disconnect", handleConnectionLost);
    socket.connect();

    return () => {
      clearTimeout(retryTimer);
      // off avant disconnect, sinon on relance une connexion qu'on vient de fermer
      socket.off("connect", handleConnect);
      socket.off("connect_error", handleConnectionLost);
      socket.off("disconnect", handleConnectionLost);
      socket.disconnect();
    };
  }, [socket]);

  const sendSocketEvent = useCallback(
    async <ResponseData,>(
      eventName: string,
      payload?: unknown,
      timeoutInMilliseconds = ACKNOWLEDGEMENT_TIMEOUT_IN_MILLISECONDS,
    ) => {
      // sans contenu on envoie rien, sinon le back recoit null
      const eventArguments = payload === undefined ? [] : [payload];
      const response: SocketResponse<ResponseData> = await socket
        .timeout(timeoutInMilliseconds)
        .emitWithAck(eventName, ...eventArguments)
        .catch(() => {
          throw new Error("Le serveur ne répond pas");
        });

      if (!response.ok) {
        throw new Error(response.reason);
      }
      return response.data;
    },
    [socket],
  );

  return <SocketContext value={{ socket, isConnectionLost, sendSocketEvent }}>{children}</SocketContext>;
}
