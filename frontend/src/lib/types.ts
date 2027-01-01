import type { EncryptedPrivateKey } from "./crypto";

export type User = {
  id: string;
  email: string;
  username: string;
  role: "USER" | "ADMIN";
  publicKey: string;
};

export type LoginResponse = EncryptedPrivateKey & { user: User };

type RoomDetails = {
  id: string;
  type: "GROUP" | "DIRECT";
};

// tel que le serveur l'envoie, cle encore chiffree
export type ServerRoom = RoomDetails & {
  name: string | null;
  // rempli que pour une conversation privee
  otherMember: Member | null;
  wrappedKey: string;
  wrappedKeyNonce: string;
  wrapperPublicKey: string;
};

// roomKey a null si on arrive pas a la dechiffrer
export type Room = RoomDetails & { name: string; roomKey: CryptoKey | null };

type MessageDetails = {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  sentAt: string;
  recalledAt: string | null;
  // si oui, le texte est le nom du fichier
  hasImage: boolean;
};

export type ServerMessage = MessageDetails & { ciphertext: string; nonce: string; readerNames: string[] };

export type ReaderNamesByMessageId = Record<string, string[]>;

export type Member = { id: string; username: string };

export type JoinedRoom = { members: Member[]; onlineUserIds: string[]; messages: ServerMessage[] };

// text a null si on arrive pas a le dechiffrer
export type Message = MessageDetails & { text: string | null; isRecalled: boolean };

export type News = {
  id: string;
  title: string;
  content: string;
  authorId: string;
  authorName: string;
  publishedAt: string;
};

// "Notification" tout court existe deja dans le navigateur
export type UserNotification = {
  id: string;
  type: "NEW_MESSAGE" | "ROOM_INVITATION" | "ROOM_EXCLUSION" | "NEW_LOGIN";
  payload: { roomId?: string; roomName?: string | null; senderName?: string; inviterName?: string };
  readAt: string | null;
  createdAt: string;
};

export type DashboardRoom = {
  id: string;
  name: string;
  messageCount: number;
  messagesPerMinute: number;
  members: { id: string; username: string; role: User["role"]; isOnline: boolean; isBanned: boolean }[];
};

// recu par les admins seulement
export type DashboardData = { connectedUserCount: number; rooms: DashboardRoom[] };
