// memes parametres que cote front, sinon le navigateur pourra pas dechiffrer
const PBKDF2_ITERATIONS = 600_000;
const AES_ALGORITHM = { name: "AES-GCM", length: 256 };

async function encryptBytes(key: CryptoKey, bytes: ArrayBuffer | Uint8Array<ArrayBuffer>) {
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, bytes);
  return {
    ciphertext: Buffer.from(ciphertext).toString("base64"),
    nonce: Buffer.from(nonce).toString("base64"),
  };
}

export async function generateIdentityKeyPair() {
  return crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]);
}

export async function encryptPrivateKeyWithPassword(privateKey: CryptoKey, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));

  const passwordKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveKey",
  ]);
  const encryptionKey = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    passwordKey,
    AES_ALGORITHM,
    false,
    ["encrypt"],
  );

  const privateKeyJson = JSON.stringify(await crypto.subtle.exportKey("jwk", privateKey));
  const { ciphertext, nonce } = await encryptBytes(encryptionKey, new TextEncoder().encode(privateKeyJson));

  return {
    encryptedPrivateKey: ciphertext,
    privateKeyNonce: nonce,
    privateKeySalt: Buffer.from(salt).toString("base64"),
  };
}

export function generateRoomKey() {
  return crypto.subtle.generateKey(AES_ALGORITHM, true, ["encrypt"]);
}

// comme une invitation : secret ECDH entre celui qui invite et l'invite
export async function wrapRoomKey(roomKey: CryptoKey, wrapperPrivateKey: CryptoKey, recipientPublicKey: CryptoKey) {
  const sharedKey = await crypto.subtle.deriveKey(
    { name: "ECDH", public: recipientPublicKey },
    wrapperPrivateKey,
    AES_ALGORITHM,
    false,
    ["encrypt"],
  );
  const { ciphertext, nonce } = await encryptBytes(sharedKey, await crypto.subtle.exportKey("raw", roomKey));

  return { wrappedKey: ciphertext, wrappedKeyNonce: nonce };
}

export function encryptText(roomKey: CryptoKey, text: string) {
  return encryptBytes(roomKey, new TextEncoder().encode(text));
}
