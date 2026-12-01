import bcrypt from "bcryptjs";
import { prisma } from "../src/db.js";
import { Role } from "../src/generated/prisma/client.js";

// Test accounts (also listed in the README). Idempotent: safe to run on every start.
const accounts = [
  { email: "admin@wtr.local", username: "admin", password: "admin1234", role: Role.ADMIN },
  { email: "alice@wtr.local", username: "alice", password: "user1234", role: Role.USER },
  { email: "bob@wtr.local", username: "bob", password: "user1234", role: Role.USER },
];

async function main() {
  for (const { password, ...account } of accounts) {
    const passwordHash = await bcrypt.hash(password, 10);
    await prisma.user.upsert({
      where: { email: account.email },
      update: { username: account.username, role: account.role, passwordHash },
      create: { ...account, passwordHash },
    });
    console.log(`[seed] ${account.role.padEnd(5)} ${account.email} / ${password}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
