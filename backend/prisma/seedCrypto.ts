// memes parametres que cote front, sinon le navigateur pourra pas dechiffrer
const PBKDF2_ITERATIONS = 600_000;

export async function generateIdentityKeyPair() {
  return crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveKey"]);
}

export async function encryptPrivateKeyWithPassword(privateKey: CryptoKey, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const nonce = crypto.getRandomValues(new Uint8Array(12));

  const passwordKey = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveKey",
  ]);
  const encryptionKey = await crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITERATIONS },
    passwordKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"],
  );

  const privateKeyJson = JSON.stringify(await crypto.subtle.exportKey("jwk", privateKey));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: nonce },
    encryptionKey,
    new TextEncoder().encode(privateKeyJson),
  );

  return {
    encryptedPrivateKey: Buffer.from(ciphertext).toString("base64"),
    privateKeyNonce: Buffer.from(nonce).toString("base64"),
    privateKeySalt: Buffer.from(salt).toString("base64"),
  };
}
