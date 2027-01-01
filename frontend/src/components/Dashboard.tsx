"use client";

import { useState } from "react";
import type { DashboardRoom } from "@/lib/types";
import { useSocket } from "@/providers/SocketProvider";
import { useStream } from "@/providers/StreamProvider";

type DashboardMember = DashboardRoom["members"][number];

function getMemberStatus({ isBanned, isOnline }: DashboardMember) {
  if (isBanned) {
    return "exclu";
  }
  return isOnline ? "en ligne" : "hors ligne";
}

function MemberRow({ room, member }: { room: DashboardRoom; member: DashboardMember }) {
  const { sendSocketEvent } = useSocket();
  const [confirmationMessage, setConfirmationMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const canBeExcluded = member.role !== "ADMIN" && !member.isBanned;

  async function excludeMember() {
    if (!window.confirm(`Exclure ${member.username} du salon ${room.name} ?`)) {
      return;
    }
    setErrorMessage("");
    try {
      await sendSocketEvent("member:ban", { roomId: room.id, userId: member.id });
      setConfirmationMessage(`${member.username} a été exclu`);
    } catch (error) {
      setErrorMessage((error as Error).message);
    }
  }

  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className={`size-2 rounded-full ${member.isOnline && !member.isBanned ? "bg-accent" : "bg-border"}`} />
      <span>{member.username}</span>
      <span className={member.isBanned ? "text-danger" : "opacity-50"}>{getMemberStatus(member)}</span>
      {canBeExcluded && (
        <button type="button" onClick={excludeMember} className="ml-auto cursor-pointer underline hover:text-danger">
          Exclure
        </button>
      )}
      {confirmationMessage && <p className="w-full text-accent">{confirmationMessage}</p>}
      {errorMessage && (
        <p role="alert" className="w-full text-danger">
          {errorMessage}
        </p>
      )}
    </li>
  );
}

function RoomCard({ room }: { room: DashboardRoom }) {
  const activeMembers = room.members.filter((member) => !member.isBanned);
  const onlineMemberCount = activeMembers.filter((member) => member.isOnline).length;

  return (
    <article className="flex flex-col gap-3 rounded border border-border bg-surface p-4">
      <h3 className="font-semibold text-accent">{room.name}</h3>
      <p className="text-sm">
        {onlineMemberCount} en ligne sur {activeMembers.length}
      </p>
      <p className="text-sm">
        <span className="text-2xl font-semibold">{room.messagesPerMinute}</span>{" "}
        {room.messagesPerMinute === 1 ? "message" : "messages"} par minute, {room.messageCount} au total
      </p>
      <ul className="flex flex-col gap-1 text-sm">
        {room.members.map((member) => (
          <MemberRow key={member.id} room={room} member={member} />
        ))}
      </ul>
    </article>
  );
}

export default function Dashboard() {
  const { dashboard } = useStream();

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Tableau de bord</h2>
      {!dashboard && <p>Chargement...</p>}
      {dashboard && (
        <>
          <p>
            <span className="text-4xl font-semibold text-accent">{dashboard.connectedUserCount}</span> en ligne
            actuellement
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            {dashboard.rooms.map((room) => (
              <RoomCard key={room.id} room={room} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
