"use client";

import Link from "next/link";
import CreateRoomForm from "@/components/CreateRoomForm";
import { useRooms } from "@/providers/RoomsProvider";

export default function Home() {
  const { rooms, roomsErrorMessage } = useRooms();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4">
      <h1 className="text-2xl font-semibold">Salons</h1>
      <CreateRoomForm />
      {roomsErrorMessage && <p className="text-danger">{roomsErrorMessage}</p>}
      {!rooms && !roomsErrorMessage && <p>Chargement...</p>}
      {rooms?.length === 0 && <p>Aucun salon pour le moment, crée le premier.</p>}
      <ul className="flex flex-col gap-2">
        {rooms?.map((room) => (
          <li key={room.id}>
            <Link href={`/rooms/${room.id}`} className="block rounded border border-border bg-surface px-4 py-3 hover:border-accent">
              {room.name}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
