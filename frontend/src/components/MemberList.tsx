"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Member } from "@/lib/types";
import { useRooms } from "@/providers/RoomsProvider";
import { useSession } from "@/providers/SessionProvider";

type MemberListProps = { members: Member[]; onlineUserIds: string[]; canWriteInPrivate: boolean };

export default function MemberList({ members, onlineUserIds, canWriteInPrivate }: MemberListProps) {
  const router = useRouter();
  const { currentUser } = useSession();
  const { openPrivateRoom } = useRooms();
  const [errorMessage, setErrorMessage] = useState("");
  const [isOpeningPrivateRoom, setIsOpeningPrivateRoom] = useState(false);
  const isOnline = (member: Member) => onlineUserIds.includes(member.id);
  // les connectes en premier, puis par pseudo
  const sortedMembers = [...members].sort(
    (first, second) =>
      Number(isOnline(second)) - Number(isOnline(first)) || first.username.localeCompare(second.username),
  );

  async function writeInPrivate(username: string) {
    setErrorMessage("");
    setIsOpeningPrivateRoom(true);
    try {
      router.push(`/rooms/${await openPrivateRoom(username)}`);
    } catch (error) {
      setErrorMessage((error as Error).message);
    }
    setIsOpeningPrivateRoom(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <ul aria-label="Membres" className="flex flex-wrap gap-2">
        {sortedMembers.map((member) => (
          <li key={member.id} className="flex items-center gap-2 rounded border border-border px-3 py-1 text-sm">
            <span className={`size-2 rounded-full ${isOnline(member) ? "bg-accent" : "bg-border"}`} />
            <span className={isOnline(member) ? "font-semibold" : "opacity-50"}>{member.username}</span>
            <span className="opacity-50">{isOnline(member) ? "en ligne" : "hors ligne"}</span>
            {canWriteInPrivate && member.id !== currentUser.id && (
              <button
                type="button"
                onClick={() => writeInPrivate(member.username)}
                disabled={isOpeningPrivateRoom}
                className="cursor-pointer underline hover:text-accent disabled:cursor-wait"
              >
                Message privé
              </button>
            )}
          </li>
        ))}
      </ul>
      {errorMessage && (
        <p role="alert" className="text-sm text-danger">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
