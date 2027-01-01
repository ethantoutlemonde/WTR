"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { decryptText } from "@/lib/crypto";
import { addMissingById } from "@/lib/lists";
import type { JoinedRoom, Member, Message, ReaderNamesByMessageId, ServerMessage } from "@/lib/types";
import { useSocket } from "@/providers/SocketProvider";

function addMessage(messages: Message[], newMessage: Message) {
  if (messages.some((message) => message.id === newMessage.id)) {
    return messages;
  }
  // le dechiffrement est async, on retrie pour garder l'ordre
  return [...messages, newMessage].sort((first, second) => first.sentAt.localeCompare(second.sentAt));
}

// les lectures se cumulent sans jamais revenir en arriere : l'ordre d'arrivee compte pas
function addReaders(currentReaderNames: ReaderNamesByMessageId, messageIds: string[], readerNames: string[]) {
  const updatedReaderNames = { ...currentReaderNames };
  for (const messageId of messageIds) {
    updatedReaderNames[messageId] = [...new Set([...(updatedReaderNames[messageId] ?? []), ...readerNames])];
  }
  return updatedReaderNames;
}

// tout ce qui vit dans un salon ouvert : membres, connectes, messages, lecteurs
export function useJoinedRoom(roomId: string, roomKey: CryptoKey) {
  const { socket, sendSocketEvent } = useSocket();
  const [members, setMembers] = useState<Member[]>([]);
  const [excludedMemberIds, setExcludedMemberIds] = useState<string[]>([]);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [readerNamesByMessageId, setReaderNamesByMessageId] = useState<ReaderNamesByMessageId>({});
  // ranges a part comme les lecteurs : un rappel peut arriver avant son message
  const [recalledMessageIds, setRecalledMessageIds] = useState<string[]>([]);
  const [historyErrorMessage, setHistoryErrorMessage] = useState("");
  const [isHistoryLoaded, setIsHistoryLoaded] = useState(false);

  // useEffectEvent : la cle change d'objet a chaque reconnexion, faut pas relancer l'effet pour ca
  const openMessage = useEffectEvent(async ({ ciphertext, nonce, ...message }: ServerMessage): Promise<Message> => {
    const text = await decryptText(roomKey, ciphertext, nonce).catch(() => null);
    return { ...message, text, isRecalled: message.recalledAt !== null };
  });

  useEffect(() => {
    // invites arrives pendant le chargement, pour pas les ecraser avec la liste
    let membersAddedWhileLoading: Member[] = [];

    async function joinRoom() {
      membersAddedWhileLoading = [];
      try {
        const joinedRoom = await sendSocketEvent<JoinedRoom>("room:join", { roomId });
        // avant de dechiffrer, sinon on ecrase une presence plus recente
        setMembers(addMissingById(joinedRoom.members, membersAddedWhileLoading));
        setOnlineUserIds(joinedRoom.onlineUserIds);
        setReaderNamesByMessageId((currentReaderNames) =>
          joinedRoom.messages.reduce(
            (readers, { id, readerNames }) => addReaders(readers, [id], readerNames),
            currentReaderNames,
          ),
        );
        const recalledIdsInHistory = joinedRoom.messages.filter((message) => message.recalledAt).map(({ id }) => id);
        setRecalledMessageIds((currentIds) => [...currentIds, ...recalledIdsInHistory]);
        const history = await Promise.all(joinedRoom.messages.map((serverMessage) => openMessage(serverMessage)));
        // on fusionne : des messages ont pu arriver en direct pendant le chargement
        setMessages((currentMessages) => history.reduce(addMessage, currentMessages));
        setHistoryErrorMessage("");
        setIsHistoryLoaded(true);
      } catch (error) {
        setHistoryErrorMessage((error as Error).message);
      }
    }

    async function handleNewMessage(serverMessage: ServerMessage) {
      // le socket recoit les messages de tous mes salons
      if (serverMessage.roomId !== roomId) {
        return;
      }
      const message = await openMessage(serverMessage);
      setMessages((currentMessages) => addMessage(currentMessages, message));
    }

    function handlePresenceUpdate(presence: { roomId: string; onlineUserIds: string[] }) {
      if (presence.roomId === roomId) {
        setOnlineUserIds(presence.onlineUserIds);
      }
    }

    function handleMemberAdded(addition: { roomId: string; member: Member }) {
      if (addition.roomId === roomId) {
        membersAddedWhileLoading.push(addition.member);
        setMembers((currentMembers) => addMissingById(currentMembers, [addition.member]));
      }
    }

    function handleMessagesRead(read: { roomId: string; messageIds: string[]; readerName: string }) {
      if (read.roomId === roomId) {
        setReaderNamesByMessageId((currentReaderNames) =>
          addReaders(currentReaderNames, read.messageIds, [read.readerName]),
        );
      }
    }

    function handleMessageRecalled(recall: { roomId: string; messageId: string }) {
      if (recall.roomId === roomId) {
        setRecalledMessageIds((currentIds) => [...currentIds, recall.messageId]);
      }
    }

    function handleMemberBanned(ban: { roomId: string; userId: string }) {
      if (ban.roomId === roomId) {
        setExcludedMemberIds((currentIds) => [...currentIds, ban.userId]);
      }
    }

    socket.on("message:new", handleNewMessage);
    socket.on("member:banned", handleMemberBanned);
    socket.on("message:recalled", handleMessageRecalled);
    socket.on("message:read", handleMessagesRead);
    socket.on("presence:update", handlePresenceUpdate);
    socket.on("member:added", handleMemberAdded);
    socket.on("connect", joinRoom);
    // deja connecte : l'evenement connect viendra pas. Relance aussi quand on revient sur la page
    if (socket.connected) {
      joinRoom();
    }

    return () => {
      socket.off("message:new", handleNewMessage);
      socket.off("member:banned", handleMemberBanned);
      socket.off("message:recalled", handleMessageRecalled);
      socket.off("message:read", handleMessagesRead);
      socket.off("presence:update", handlePresenceUpdate);
      socket.off("member:added", handleMemberAdded);
      socket.off("connect", joinRoom);
    };
  }, [socket, sendSocketEvent, roomId]);

  // le texte d'un message rappele disparait chez tout le monde
  const messagesWithRecalls = messages.map((message) =>
    recalledMessageIds.includes(message.id) ? { ...message, text: null, isRecalled: true } : message,
  );

  return {
    members: members.filter((member) => !excludedMemberIds.includes(member.id)),
    onlineUserIds,
    messages: messagesWithRecalls,
    readerNamesByMessageId,
    isHistoryLoaded,
    historyErrorMessage,
  };
}
