"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { unwrapRoomKey } from "@/lib/crypto";
import { addMissingById } from "@/lib/lists";
import type { Room, ServerRoom } from "@/lib/types";
import { useSession } from "@/providers/SessionProvider";
import { useSocket } from "@/providers/SocketProvider";

type RoomsContextValue = {
  // null tant que la liste est pas arrivee
  rooms: Room[] | null;
  // salons dont on vient d'etre exclu, pour le dire sur la page
  excludedRoomIds: string[];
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

export default function RoomsProvider({ children }: { children: ReactNode }) {
  const { currentUser, privateKey } = useSession();
  const { socket, sendSocketEvent } = useSocket();
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [roomsErrorMessage, setRoomsErrorMessage] = useState("");
  // range a part : l'exclusion peut arriver pendant que la liste charge
  const [excludedRoomIds, setExcludedRoomIds] = useState<string[]>([]);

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
          setRooms(addMissingById(loadedRooms, roomsAddedWhileLoading));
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
        setRooms((currentRooms) => currentRooms && addMissingById(currentRooms, [addedRoom]));
      }
    }

    function handleMemberBanned(ban: { roomId: string; userId: string }) {
      if (ban.userId === currentUser.id) {
        setExcludedRoomIds((currentIds) => [...currentIds, ban.roomId]);
      }
    }

    // a chaque connexion : on rattrape ce qu'on a pu rater pendant une coupure
    socket.on("connect", loadRooms);
    socket.on("room:added", handleRoomAdded);
    socket.on("member:banned", handleMemberBanned);

    return () => {
      isOutdated = true;
      socket.off("connect", loadRooms);
      socket.off("room:added", handleRoomAdded);
      socket.off("member:banned", handleMemberBanned);
      setRooms(null);
      setExcludedRoomIds([]);
    };
  }, [currentUser.id, privateKey, socket, sendSocketEvent]);

  const visibleRooms = rooms && rooms.filter((room) => !excludedRoomIds.includes(room.id));

  return (
    <RoomsContext value={{ rooms: visibleRooms, excludedRoomIds, roomsErrorMessage }}>{children}</RoomsContext>
  );
}
