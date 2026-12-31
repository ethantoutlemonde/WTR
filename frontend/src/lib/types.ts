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
  name: string | null;
  type: "GROUP" | "DIRECT";
};

// tel que le serveur l'envoie, cle encore chiffree
export type ServerRoom = RoomDetails & {
  wrappedKey: string;
  wrappedKeyNonce: string;
  wrapperPublicKey: string;
};

// roomKey a null si on arrive pas a la dechiffrer
export type Room = RoomDetails & { roomKey: CryptoKey | null };
