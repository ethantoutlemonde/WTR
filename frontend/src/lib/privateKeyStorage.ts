import { exportPrivateKeyToJson, importPrivateKeyFromJson } from "./crypto";

function getPrivateKeyStorageName(userId: string) {
  return `privateKey:${userId}`;
}

export async function savePrivateKey(userId: string, privateKey: CryptoKey) {
  localStorage.setItem(getPrivateKeyStorageName(userId), await exportPrivateKeyToJson(privateKey));
}

export async function loadPrivateKey(userId: string) {
  const privateKeyJson = localStorage.getItem(getPrivateKeyStorageName(userId));
  return privateKeyJson ? importPrivateKeyFromJson(privateKeyJson) : null;
}

export function removePrivateKey(userId: string) {
  localStorage.removeItem(getPrivateKeyStorageName(userId));
}
