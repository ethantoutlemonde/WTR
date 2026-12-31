"use client";

import SingleFieldForm from "@/components/SingleFieldForm";
import { wrapRoomKey } from "@/lib/crypto";
import { useSession } from "@/providers/SessionProvider";
import { useSocket } from "@/providers/SocketProvider";

type InviteMemberFormProps = { roomId: string; roomKey: CryptoKey };

export default function InviteMemberForm({ roomId, roomKey }: InviteMemberFormProps) {
  const { privateKey } = useSession();
  const { sendSocketEvent } = useSocket();

  async function inviteMember(emailOrUsername: string) {
    const foundUser = await sendSocketEvent<{ id: string; username: string; publicKey: string }>("user:find", {
      emailOrUsername,
    });
    // on chiffre la cle du salon rien que pour l'invite
    const wrappedRoomKey = await wrapRoomKey(roomKey, privateKey, foundUser.publicKey);
    await sendSocketEvent("room:invite", { roomId, userId: foundUser.id, ...wrappedRoomKey });
    return `${foundUser.username} a été invité`;
  }

  return (
    <SingleFieldForm label="Inviter (email ou pseudo)" name="invitee" buttonLabel="Inviter" sendValue={inviteMember} />
  );
}
