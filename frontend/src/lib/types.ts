import type { EncryptedPrivateKey } from "./crypto";

export type User = {
  id: string;
  email: string;
  username: string;
  role: "USER" | "ADMIN";
  publicKey: string;
};

export type LoginResponse = EncryptedPrivateKey & { user: User };
