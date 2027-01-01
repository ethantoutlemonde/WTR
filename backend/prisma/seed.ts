import argon2 from "argon2";
import { prisma } from "../src/db.js";
import { NotificationType, Role, RoomType } from "../src/generated/prisma/client.js";
import { getDirectKey } from "../src/realtime/roomAccess.js";
import {
  encryptPrivateKeyWithPassword,
  encryptText,
  generateIdentityKeyPair,
  generateRoomKey,
  wrapRoomKey,
} from "./seedCrypto.js";

// comptes de test (aussi dans le README)
const accounts = [
  { email: "admin@wtr.local", username: "admin", password: "admin1234", role: Role.ADMIN },
  { email: "alice@wtr.local", username: "alice", password: "user1234", role: Role.USER },
  { email: "bob@wtr.local", username: "bob", password: "user1234", role: Role.USER },
];

type SeededRoom = {
  name: string | null;
  creatorName: string;
  memberNames: string[];
  messages: { senderName: string; minutesAgo: number; text: string; readByNames?: string[]; isRecalled?: boolean }[];
};

// l'admin est pas dans "Equipe securite" : il voit l'activite mais peut rien lire
// name a null = conversation privee
const rooms: SeededRoom[] = [
  {
    name: "General",
    creatorName: "admin",
    memberNames: ["admin", "alice", "bob"],
    messages: [
      { senderName: "admin", minutesAgo: 290, text: "Bonjour à tous, ce salon sert aux annonces de l'équipe." },
      // deja lu : montre le refus de rappel
      { senderName: "alice", minutesAgo: 285, text: "Salut ! Tout s'affiche bien de mon côté.", readByNames: ["bob"] },
      { senderName: "bob", minutesAgo: 270, text: "Hello, pareil ici. On fait le point cet après-midi ?" },
      { senderName: "admin", minutesAgo: 200, text: "Oui. Pensez à mettre à jour vos postes avant vendredi." },
      // pas lu et vieux : refus "delai depasse", tant que bob ou admin a pas ouvert le salon
      { senderName: "alice", minutesAgo: 90, text: "C'est fait pour le mien." },
      { senderName: "alice", minutesAgo: 60, text: "Message envoyé par erreur.", isRecalled: true },
      { senderName: "bob", minutesAgo: 45, text: "Le mien redémarre, je confirme juste après." },
    ],
  },
  {
    name: "Equipe securite",
    creatorName: "alice",
    memberNames: ["alice", "bob"],
    messages: [
      { senderName: "alice", minutesAgo: 180, text: "Plusieurs connexions ratées sur le serveur cette nuit." },
      { senderName: "bob", minutesAgo: 175, text: "Depuis la même adresse ?" },
      { senderName: "alice", minutesAgo: 170, text: "Oui, toujours la même. La limite d'essais a bien tenu." },
      { senderName: "bob", minutesAgo: 120, text: "Je la bloque au niveau du pare-feu." },
      { senderName: "alice", minutesAgo: 30, text: "Parfait, je le note dans le compte rendu." },
    ],
  },
  {
    name: null,
    creatorName: "alice",
    memberNames: ["alice", "admin"],
    messages: [
      { senderName: "alice", minutesAgo: 80, text: "Tu as deux minutes pour relire le compte rendu ?" },
      { senderName: "admin", minutesAgo: 75, text: "Oui, envoie-le moi ici.", readByNames: ["alice"] },
      { senderName: "alice", minutesAgo: 70, text: "Je le finis et je te le passe." },
    ],
  },
];

const securityBulletins = [
  {
    title: "Mises à jour à installer avant vendredi",
    content: "Une faille corrigée touche les navigateurs. Mettez le vôtre à jour puis redémarrez votre poste.",
    minutesAgo: 2900,
  },
  {
    title: "Campagne d'hameçonnage en cours",
    content: "Des emails imitent le support et demandent votre mot de passe. Ne cliquez pas, signalez-les.",
    minutesAgo: 1450,
  },
  {
    title: "Connexions suspectes bloquées",
    content: "Une adresse a multiplié les essais de connexion cette nuit. Elle est bloquée, aucun compte n'est touché.",
    minutesAgo: 110,
  },
];

// 2 non lues par compte, raccord avec les salons du dessus
const seededNotifications = [
  { username: "admin", type: NotificationType.NEW_MESSAGE, roomName: "General", senderName: "bob", minutesAgo: 45 },
  { username: "admin", type: NotificationType.NEW_LOGIN, minutesAgo: 10 },
  { username: "alice", type: NotificationType.ROOM_INVITATION, roomName: "General", inviterName: "admin", minutesAgo: 294 },
  { username: "alice", type: NotificationType.NEW_MESSAGE, roomName: "General", senderName: "bob", minutesAgo: 45 },
  { username: "bob", type: NotificationType.ROOM_INVITATION, roomName: "Equipe securite", inviterName: "alice", minutesAgo: 184 },
  { username: "bob", type: NotificationType.NEW_MESSAGE, roomName: "Equipe securite", senderName: "alice", minutesAgo: 30 },
];

async function buildUser({ password, ...account }: (typeof accounts)[number]) {
  const { publicKey, privateKey } = await generateIdentityKeyPair();
  const data = {
    // id choisi ici, la conversation privee en a besoin
    id: crypto.randomUUID(),
    ...account,
    passwordHash: await argon2.hash(password),
    publicKey: JSON.stringify(await crypto.subtle.exportKey("jwk", publicKey)),
    ...(await encryptPrivateKeyWithPassword(privateKey, password)),
  };

  // les cles en clair servent juste a fabriquer les salons
  return { username: account.username, publicKey, privateKey, data };
}

function getDateMinutesAgo(minutes: number) {
  return new Date(Date.now() - minutes * 60_000);
}

async function buildRoomData(room: SeededRoom, users: Awaited<ReturnType<typeof buildUser>>[]) {
  const findUser = (username: string) => users.find((user) => user.username === username)!;
  const roomKey = await generateRoomKey();
  const creator = findUser(room.creatorName);

  const memberships = await Promise.all(
    room.memberNames.map(async (memberName) => ({
      user: { connect: { username: memberName } },
      wrappedBy: { connect: { username: creator.username } },
      ...(await wrapRoomKey(roomKey, creator.privateKey, findUser(memberName).publicKey)),
    })),
  );
  const messages = await Promise.all(
    room.messages.map(async ({ senderName, minutesAgo, text, readByNames = [], isRecalled }) => ({
      sender: { connect: { username: senderName } },
      sentAt: getDateMinutesAgo(minutesAgo),
      ...(await encryptText(roomKey, text)),
      // rappele : le chiffre est efface, comme en vrai
      ...(isRecalled && { ciphertext: "", recalledAt: getDateMinutesAgo(minutesAgo - 1) }),
      reads: { create: readByNames.map((username) => ({ user: { connect: { username } } })) },
    })),
  );

  return {
    name: room.name,
    type: room.name ? RoomType.GROUP : RoomType.DIRECT,
    directKey: room.name ? null : getDirectKey(room.memberNames.map((memberName) => findUser(memberName).data.id)),
    // cree juste avant son 1er message, ca donne aussi l'ordre de la liste
    createdAt: getDateMinutesAgo(room.messages[0].minutesAgo + 5),
    memberships: { create: memberships },
    messages: { create: messages },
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
  const users = await Promise.all(accounts.map(buildUser));
  const roomsData = await Promise.all(rooms.map((room) => buildRoomData(room, users)));

  // tout ou rien, pour jamais avoir une base a moitie remplie
  await prisma.$transaction(async (transaction) => {
    if (shouldResetDatabase) {
      // dans cet ordre a cause des cles etrangeres
      await transaction.notification.deleteMany();
      await transaction.news.deleteMany();
      await transaction.messageRead.deleteMany();
      await transaction.message.deleteMany();
      await transaction.roomMembership.deleteMany();
      await transaction.room.deleteMany();
      await transaction.user.deleteMany();
    }
    await transaction.user.createMany({ data: users.map((user) => user.data) });
    const roomIdsByName = new Map<string, string>();
    for (const roomData of roomsData) {
      const room = await transaction.room.create({ data: roomData });
      if (roomData.name) {
        roomIdsByName.set(roomData.name, room.id);
      }
    }
    for (const { username, type, minutesAgo, roomName, ...names } of seededNotifications) {
      await transaction.notification.create({
        data: {
          type,
          // une nouvelle connexion concerne aucun salon
          payload: roomName ? { roomId: roomIdsByName.get(roomName), roomName, ...names } : {},
          createdAt: getDateMinutesAgo(minutesAgo),
          user: { connect: { username } },
        },
      });
    }
    for (const { title, content, minutesAgo } of securityBulletins) {
      await transaction.news.create({
        data: {
          title,
          content,
          publishedAt: getDateMinutesAgo(minutesAgo),
          author: { connect: { username: "admin" } },
        },
      });
    }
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
