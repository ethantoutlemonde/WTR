// memes parametres que backend/prisma/seedCrypto.ts, a garder synchro
const PBKDF2_ITERATIONS = 600_000;
const ECDH_ALGORITHM = { name: "ECDH", namedCurve: "P-256" };

export type EncryptedPrivateKey = {
  encryptedPrivateKey: string;
  privateKeyNonce: string;
  privateKeySalt: string;
};

export function encodeBase64(bytes: Uint8Array) {
  return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""));
}

export function decodeBase64(base64Text: string) {
  return Uint8Array.from(atob(base64Text), (character) => character.charCodeAt(0));
}

export async function encryptBytes(key: CryptoKey, bytes: Uint8Array<ArrayBuffer>) {
  // nouveau nonce a chaque fois, jamais 2 fois le meme en AES-GCM
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, bytes);
  return { ciphertext: new Uint8Array(ciphertext), nonce };
}

export async function decryptBytes(key: CryptoKey, ciphertext: Uint8Array<ArrayBuffer>, nonce: Uint8Array<ArrayBuffer>) {
  const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv: nonce }, key, ciphertext);
  return new Uint8Array(bytes);
}

export function generateIdentityKeyPair() {
  return crypto.subtle.generateKey(ECDH_ALGORITHM, true, ["deriveKey"]);
}

export async function exportPrivateKeyToJson(privateKey: CryptoKey) {
  return JSON.stringify(await crypto.subtle.exportKey("jwk", privateKey));
}

export function importPrivateKeyFromJson(privateKeyJson: string) {
  return crypto.subtle.importKey("jwk", JSON.parse(privateKeyJson), ECDH_ALGORITHM, true, ["deriveKey"]);
}

async function deriveKeyFromPassword(password: string, salt: Uint8Array<ArrayBuffer>) {
  const passwordKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    passwordKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export async function encryptPrivateKeyWithPassword(
  privateKey: CryptoKey,
  password: string,
): Promise<EncryptedPrivateKey> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const passwordKey = await deriveKeyFromPassword(password, salt);
  const privateKeyJson = await exportPrivateKeyToJson(privateKey);
  const { ciphertext, nonce } = await encryptBytes(passwordKey, new TextEncoder().encode(privateKeyJson));

  return {
    encryptedPrivateKey: encodeBase64(ciphertext),
    privateKeyNonce: encodeBase64(nonce),
    privateKeySalt: encodeBase64(salt),
  };
}

// echoue si le mot de passe est pas le bon
export async function decryptPrivateKeyWithPassword(
  { encryptedPrivateKey, privateKeyNonce, privateKeySalt }: EncryptedPrivateKey,
  password: string,
) {
  const passwordKey = await deriveKeyFromPassword(password, decodeBase64(privateKeySalt));
  const privateKeyBytes = await decryptBytes(
    passwordKey,
    decodeBase64(encryptedPrivateKey),
    decodeBase64(privateKeyNonce),
  );

  return importPrivateKeyFromJson(new TextDecoder().decode(privateKeyBytes));
}
