"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { unwrapRoomKey } from "@/lib/crypto";
import type { Room, ServerRoom } from "@/lib/types";
import { useSession } from "@/providers/SessionProvider";
import { useSocket } from "@/providers/SocketProvider";

type RoomsContextValue = {
  // null tant que la liste est pas arrivee
  rooms: Room[] | null;
  roomsErrorMessage: string;
};

const RoomsContext = createContext<RoomsContextValue | null>(null);

export function useRooms() {
  const roomsContext = useContext(RoomsContext);
  if (!roomsContext) {
    throw new Error("useRooms doit etre utilise sous RoomsProvider");
  }
  return roomsContext;
}

function addMissingRooms(rooms: Room[], otherRooms: Room[]) {
  const newRooms = otherRooms.filter((otherRoom) => !rooms.some((room) => room.id === otherRoom.id));
  return [...rooms, ...newRooms];
}

export default function RoomsProvider({ children }: { children: ReactNode }) {
  const { privateKey } = useSession();
  const { socket, sendSocketEvent } = useSocket();
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [roomsErrorMessage, setRoomsErrorMessage] = useState("");

  useEffect(() => {
    let isOutdated = false;
    // salons recus pendant que la liste charge, pour pas les ecraser avec
    let roomsAddedWhileLoading: Room[] = [];

    async function openRoom({ wrappedKey, wrappedKeyNonce, wrapperPublicKey, ...room }: ServerRoom): Promise<Room> {
      const roomKey = await unwrapRoomKey(wrappedKey, wrappedKeyNonce, privateKey, wrapperPublicKey).catch(() => null);
      return { ...room, roomKey };
    }

    async function loadRooms() {
      roomsAddedWhileLoading = [];
      try {
        const serverRooms = await sendSocketEvent<ServerRoom[]>("room:list");
        const loadedRooms = await Promise.all(serverRooms.map(openRoom));
        if (!isOutdated) {
          setRooms(addMissingRooms(loadedRooms, roomsAddedWhileLoading));
          setRoomsErrorMessage("");
        }
      } catch (error) {
        if (!isOutdated) {
          setRoomsErrorMessage((error as Error).message);
        }
      }
    }

    async function handleRoomAdded(serverRoom: ServerRoom) {
      const addedRoom = await openRoom(serverRoom);
      if (!isOutdated) {
        roomsAddedWhileLoading.push(addedRoom);
        setRooms((currentRooms) => currentRooms && addMissingRooms(currentRooms, [addedRoom]));
      }
    }

    // a chaque connexion : on rattrape ce qu'on a pu rater pendant une coupure
    socket.on("connect", loadRooms);
    socket.on("room:added", handleRoomAdded);

    return () => {
      isOutdated = true;
      socket.off("connect", loadRooms);
      socket.off("room:added", handleRoomAdded);
      setRooms(null);
    };
  }, [privateKey, socket, sendSocketEvent]);

  return <RoomsContext value={{ rooms, roomsErrorMessage }}>{children}</RoomsContext>;
}
