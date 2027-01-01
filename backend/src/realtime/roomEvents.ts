import type { Server, Socket } from "socket.io";
import { z } from "zod";
import { sendDashboardToAdmins } from "../dashboard/dashboard.js";
import { prisma } from "../db.js";
import { NotificationType, RoomType, type Prisma, type User } from "../generated/prisma/client.js";
import { createNotification } from "../notifications/createNotification.js";
import { handleSocketEvent, RefusedActionError } from "./handleSocketEvent.js";
import { messageQueryOptions, toClientMessage } from "./messageEvents.js";
import { filterOnlineUserIds, sendPresenceUpdate } from "./presence.js";
import { getActiveMembership, getDirectKey, getRoomChannelName, getUserChannelName } from "./roomAccess.js";

// la cle du salon chiffree pour une personne
const memberKeySchema = z.object({
  userId: z.string(),
  wrappedKey: z.string().min(1).max(200),
  wrappedKeyNonce: z.string().min(1).max(200),
});

// une conversation privee a pas de nom
const createRoomSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal(RoomType.GROUP), name: z.string().trim(), members: z.array(memberKeySchema) }),
  z.object({ type: z.literal(RoomType.DIRECT), members: z.array(memberKeySchema) }),
]);

const inviteMemberSchema = memberKeySchema.extend({ roomId: z.string() });
const findUserSchema = z.object({ emailOrUsername: z.string().trim() });
const joinRoomSchema = z.object({ roomId: z.string() });
const HISTORY_LENGTH = 100;

// les autres membres servent a nommer les conversations privees
function getRoomDetailsToInclude(userId: string) {
  return {
    room: {
      include: {
        memberships: { where: { userId: { not: userId } }, select: { user: { select: { id: true, username: true } } } },
      },
    },
    wrappedBy: { select: { publicKey: true } },
  } as const;
}
type MembershipWithRoom = Prisma.RoomMembershipGetPayload<{ include: ReturnType<typeof getRoomDetailsToInclude> }>;

// meme format pour room:list et room:added
function toClientRoom({ room, wrappedKey, wrappedKeyNonce, wrappedBy }: MembershipWithRoom) {
  const { id, name, type, memberships } = room;
  const otherMember = type === RoomType.DIRECT ? memberships[0].user : null;
  return { id, name, type, otherMember, wrappedKey, wrappedKeyNonce, wrapperPublicKey: wrappedBy.publicKey };
}

function findActiveMemberships(userId: string) {
  return prisma.roomMembership.findMany({
    where: { userId, bannedAt: null },
    include: getRoomDetailsToInclude(userId),
    orderBy: { room: { createdAt: "asc" } },
  });
}

// tous ses onglets rejoignent le salon et l'ajoutent a leur liste
function sendRoomToUser(io: Server, membership: MembershipWithRoom) {
  const userChannelName = getUserChannelName(membership.userId);
  io.in(userChannelName).socketsJoin(getRoomChannelName(membership.roomId));
  io.to(userChannelName).emit("room:added", toClientRoom(membership));
}

type MemberKey = z.infer<typeof memberKeySchema>;

// renvoie la conversation existante s'il y en a deja une
async function createDirectRoom(io: Server, currentUser: User, members: MemberKey[]): Promise<ReturnType<typeof toClientRoom>> {
  const memberIds = members.map((member) => member.userId);
  const otherUserId = memberIds.find((userId) => userId !== currentUser.id);
  if (members.length !== 2 || !memberIds.includes(currentUser.id) || !otherUserId) {
    throw new RefusedActionError("Une conversation privée se fait à deux");
  }

  const directKey = getDirectKey(memberIds);
  const existingMembership = await prisma.roomMembership.findFirst({
    where: { userId: currentUser.id, room: { directKey } },
    include: getRoomDetailsToInclude(currentUser.id),
  });
  if (existingMembership) {
    return toClientRoom(existingMembership);
  }

  const sharedRoom = await prisma.room.findFirst({
    where: {
      type: RoomType.GROUP,
      AND: memberIds.map((userId) => ({ memberships: { some: { userId, bannedAt: null } } })),
    },
  });
  if (!sharedRoom) {
    throw new RefusedActionError("Il faut un salon en commun avec cette personne");
  }

  const room = await prisma.room
    .create({
      data: {
        type: RoomType.DIRECT,
        directKey,
        // c'est moi qui ai chiffre les 2 cles
        memberships: { create: members.map((member) => ({ ...member, wrappedById: currentUser.id })) },
      },
    })
    // P2002 : l'autre l'a creee en meme temps, la contrainte unique nous arrete
    .catch((error) => {
      if (error.code !== "P2002") {
        throw error;
      }
      return null;
    });
  if (!room) {
    // elle existe maintenant, on la renvoie
    return createDirectRoom(io, currentUser, members);
  }
  const memberships = await Promise.all(
    memberIds.map((userId) =>
      prisma.roomMembership.findUniqueOrThrow({
        where: { roomId_userId: { roomId: room.id, userId } },
        include: getRoomDetailsToInclude(userId),
      }),
    ),
  );
  memberships.forEach((membership) => sendRoomToUser(io, membership));
  await sendPresenceUpdate(io, room.id);

  return toClientRoom(memberships.find((membership) => membership.userId === currentUser.id)!);
}

export async function joinActiveRooms(socket: Socket, userId: string) {
  const memberships = await findActiveMemberships(userId);
  await socket.join(memberships.map((membership) => getRoomChannelName(membership.roomId)));

  // exclu pendant la lecture ? socketsLeave est deja passe, donc on ressort nous-memes
  const bannedMemberships = await prisma.roomMembership.findMany({
    where: { userId, bannedAt: { not: null } },
    select: { roomId: true },
  });
  for (const { roomId } of bannedMemberships) {
    await socket.leave(getRoomChannelName(roomId));
  }
}

export function registerRoomEvents(io: Server, socket: Socket) {
  const currentUser: User = socket.data.user;

  handleSocketEvent(socket, "room:list", z.unknown(), async () => {
    const memberships = await findActiveMemberships(currentUser.id);
    return memberships.map(toClientRoom);
  });

  handleSocketEvent(socket, "room:create", createRoomSchema, async (newRoom) => {
    if (newRoom.type === RoomType.DIRECT) {
      return createDirectRoom(io, currentUser, newRoom.members);
    }

    const { type, name, members } = newRoom;
    if (name.length < 1 || name.length > 50) {
      throw new RefusedActionError("Le nom doit faire entre 1 et 50 caractères");
    }
    // a la creation y'a que moi, les autres arrivent par invitation
    const [creator] = members;
    if (members.length !== 1 || creator.userId !== currentUser.id) {
      throw new RefusedActionError("Un nouveau salon ne contient que toi");
    }

    const membership = await prisma.roomMembership.create({
      data: {
        room: { create: { name, type } },
        user: { connect: { id: currentUser.id } },
        wrappedBy: { connect: { id: currentUser.id } },
        wrappedKey: creator.wrappedKey,
        wrappedKeyNonce: creator.wrappedKeyNonce,
      },
      include: getRoomDetailsToInclude(currentUser.id),
    });
    sendRoomToUser(io, membership);
    await sendPresenceUpdate(io, membership.roomId);
    sendDashboardToAdmins();

    return toClientRoom(membership);
  });

  // a l'ouverture d'un salon : ses membres et ses derniers messages
  handleSocketEvent(socket, "room:join", joinRoomSchema, async ({ roomId }) => {
    await getActiveMembership(roomId, currentUser.id);

    // les plus recents d'abord pour la limite, puis remis dans l'ordre
    const latestMessages = await prisma.message.findMany({
      where: { roomId },
      orderBy: { sentAt: "desc" },
      take: HISTORY_LENGTH,
      ...messageQueryOptions,
    });
    // membres lus en dernier, pour rater le moins d'invitations possible
    const memberships = await prisma.roomMembership.findMany({
      where: { roomId, bannedAt: null },
      select: { user: { select: { id: true, username: true } } },
    });
    const members = memberships.map((membership) => membership.user);

    return {
      members,
      onlineUserIds: filterOnlineUserIds(members.map((member) => member.id)),
      messages: latestMessages.reverse().map(toClientMessage),
    };
  });

  // recherche exacte, pour pas pouvoir lister tous les comptes
  handleSocketEvent(socket, "user:find", findUserSchema, async ({ emailOrUsername }) => {
    const foundUser = await prisma.user.findFirst({
      where: { OR: [{ email: emailOrUsername.toLowerCase() }, { username: emailOrUsername }] },
      select: { id: true, username: true, publicKey: true },
    });
    if (!foundUser) {
      throw new RefusedActionError("Personne introuvable");
    }
    return foundUser;
  });

  handleSocketEvent(socket, "room:invite", inviteMemberSchema, async ({ roomId, userId, ...wrappedRoomKey }) => {
    const { room } = await getActiveMembership(roomId, currentUser.id);
    if (room.type !== RoomType.GROUP) {
      throw new RefusedActionError("Pas d'invitation dans une conversation privée");
    }

    const invitedUser = await prisma.user.findUnique({ where: { id: userId } });
    if (!invitedUser) {
      throw new RefusedActionError("Personne introuvable");
    }
    const existingMembership = await prisma.roomMembership.findUnique({
      where: { roomId_userId: { roomId, userId } },
    });
    if (existingMembership) {
      throw new RefusedActionError(existingMembership.bannedAt ? "Cette personne est exclue du salon" : "Déjà membre");
    }

    const membership = await prisma.roomMembership.create({
      data: { roomId, userId, wrappedById: currentUser.id, ...wrappedRoomKey },
      include: getRoomDetailsToInclude(userId),
    });

    const member = { id: invitedUser.id, username: invitedUser.username };
    sendRoomToUser(io, membership);
    io.to(getRoomChannelName(roomId)).emit("member:added", { roomId, member });
    await sendPresenceUpdate(io, roomId);
    sendDashboardToAdmins();
    await createNotification(userId, NotificationType.ROOM_INVITATION, {
      roomId,
      roomName: room.name,
      inviterName: currentUser.username,
    });

    return member;
  });
}
