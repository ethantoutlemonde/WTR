import argon2 from "argon2";
import { prisma } from "../src/db.js";
import { Role } from "../src/generated/prisma/client.js";
import { encryptPrivateKeyWithPassword, generateIdentityKeyPair } from "./seedCrypto.js";

// comptes de test (aussi dans le README)
const accounts = [
  { email: "admin@wtr.local", username: "admin", password: "admin1234", role: Role.ADMIN },
  { email: "alice@wtr.local", username: "alice", password: "user1234", role: Role.USER },
  { email: "bob@wtr.local", username: "bob", password: "user1234", role: Role.USER },
];

async function buildUserData({ password, ...account }: (typeof accounts)[number]) {
  const { publicKey, privateKey } = await generateIdentityKeyPair();

  return {
    ...account,
    passwordHash: await argon2.hash(password),
    publicKey: JSON.stringify(await crypto.subtle.exportKey("jwk", publicKey)),
    ...(await encryptPrivateKeyWithPassword(privateKey, password)),
  };
}

async function main() {
  const shouldResetDatabase = process.argv.includes("--reset");
  const existingAdmin = await prisma.user.findUnique({ where: { email: "admin@wtr.local" } });

  if (existingAdmin && !shouldResetDatabase) {
    console.log("[seed] Fixtures already loaded, nothing to do (use --reset to reload them)");
    return;
  }

  // prepare avant la transaction : le chiffrement est lent et elle a un timeout
  const usersData = await Promise.all(accounts.map(buildUserData));

  // tout ou rien, pour jamais avoir une base a moitie remplie
  await prisma.$transaction(async (transaction) => {
    if (shouldResetDatabase) {
      // dans cet ordre a cause des cles etrangeres
      await transaction.message.deleteMany();
      await transaction.roomMembership.deleteMany();
      await transaction.room.deleteMany();
      await transaction.user.deleteMany();
    }
    await transaction.user.createMany({ data: usersData });
  });

  for (const { role, email, password } of accounts) {
    console.log(`[seed] ${role.padEnd(5)} ${email} / ${password}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
