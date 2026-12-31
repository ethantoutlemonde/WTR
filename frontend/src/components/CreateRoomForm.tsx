"use client";

import SingleFieldForm from "@/components/SingleFieldForm";
import { generateRoomKey, wrapRoomKey } from "@/lib/crypto";
import { useSession } from "@/providers/SessionProvider";
import { useSocket } from "@/providers/SocketProvider";

export default function CreateRoomForm() {
  const { currentUser, privateKey } = useSession();
  const { sendSocketEvent } = useSocket();

  async function createRoom(name: string) {
    // la cle du salon est creee ici, le serveur la voit jamais en clair
    const roomKey = await generateRoomKey();
    const creator = { userId: currentUser.id, ...(await wrapRoomKey(roomKey, privateKey, currentUser.publicKey)) };
    // le salon arrive dans la liste via room:added
    await sendSocketEvent("room:create", { type: "GROUP", name, members: [creator] });
    return "";
  }

  return <SingleFieldForm label="Nouveau salon" name="roomName" buttonLabel="Créer" sendValue={createRoom} />;
}
