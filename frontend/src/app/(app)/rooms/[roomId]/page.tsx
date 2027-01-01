"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense } from "react";
import InviteMemberForm from "@/components/InviteMemberForm";
import MemberList from "@/components/MemberList";
import MessageForm from "@/components/MessageForm";
import MessageList from "@/components/MessageList";
import { useJoinedRoom } from "@/hooks/useJoinedRoom";
import { useMarkMessagesAsRead } from "@/hooks/useMarkMessagesAsRead";
import type { Room } from "@/lib/types";
import { useRooms } from "@/providers/RoomsProvider";

function RoomDiscussion({ room, roomKey }: { room: Room; roomKey: CryptoKey }) {
  const { members, onlineUserIds, messages, readerNamesByMessageId, isHistoryLoaded, historyErrorMessage } =
    useJoinedRoom(room.id, roomKey);
  useMarkMessagesAsRead(room.id, messages, readerNamesByMessageId);

  return (
    <>
      <MemberList members={members} onlineUserIds={onlineUserIds} />
      {room.type === "GROUP" && <InviteMemberForm roomId={room.id} roomKey={roomKey} />}
      <MessageList
        messages={messages}
        readerNamesByMessageId={readerNamesByMessageId}
        isHistoryLoaded={isHistoryLoaded}
        errorMessage={historyErrorMessage}
      />
      <MessageForm roomId={room.id} roomKey={roomKey} />
    </>
  );
}

function RoomContent() {
  const { roomId } = useParams<{ roomId: string }>();
  const { rooms, excludedRoomIds, roomsErrorMessage } = useRooms();

  if (!rooms) {
    return <p>{roomsErrorMessage || "Chargement..."}</p>;
  }
  const room = rooms.find((candidateRoom) => candidateRoom.id === roomId);
  if (!room) {
    return (
      <>
        {excludedRoomIds.includes(roomId) ? (
          <p className="text-danger">Vous avez été exclu de ce salon.</p>
        ) : (
          <p>Salon introuvable.</p>
        )}
        <Link href="/" className="text-accent hover:underline">
          Retour aux salons
        </Link>
      </>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-semibold">{room.name}</h1>
      {room.roomKey ? (
        <RoomDiscussion key={room.id} room={room} roomKey={room.roomKey} />
      ) : (
        <p className="text-danger">Impossible d&apos;ouvrir ce salon sur ce navigateur.</p>
      )}
    </>
  );
}

export default function RoomPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4">
      {/* useParams : obligatoire sous Suspense sinon le build casse */}
      <Suspense fallback={<p>Chargement...</p>}>
        <RoomContent />
      </Suspense>
    </main>
  );
}
