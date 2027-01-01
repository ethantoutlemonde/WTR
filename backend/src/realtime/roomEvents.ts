import type { Server, Socket } from "socket.io";
import { z } from "zod";
import { sendDashboardToAdmins } from "../dashboard/dashboard.js";
import { prisma } from "../db.js";
import { NotificationType, RoomType, type Prisma, type User } from "../generated/prisma/client.js";
import { createNotification } from "../notifications/createNotification.js";
import { handleSocketEvent, RefusedActionError } from "./handleSocketEvent.js";
import { messageDetailsToInclude, toClientMessage } from "./messageEvents.js";
import { filterOnlineUserIds, sendPresenceUpdate } from "./presence.js";
import { getActiveMembership, getRoomChannelName, getUserChannelName } from "./roomAccess.js";

// la cle du salon chiffree pour une personne
const memberKeySchema = z.object({
  userId: z.string(),
  wrappedKey: z.string().min(1).max(200),
  wrappedKeyNonce: z.string().min(1).max(200),
});

const createRoomSchema = z.object({
  type: z.literal(RoomType.GROUP),
  name: z.string().trim(),
  members: z.array(memberKeySchema),
});

const inviteMemberSchema = memberKeySchema.extend({ roomId: z.string() });
const findUserSchema = z.object({ emailOrUsername: z.string().trim() });
const joinRoomSchema = z.object({ roomId: z.string() });
const HISTORY_LENGTH = 100;

const roomDetailsToInclude = { room: true, wrappedBy: { select: { publicKey: true } } } as const;
type MembershipWithRoom = Prisma.RoomMembershipGetPayload<{ include: typeof roomDetailsToInclude }>;

// meme format pour room:list et room:added
function toClientRoom({ room, wrappedKey, wrappedKeyNonce, wrappedBy }: MembershipWithRoom) {
  const { id, name, type } = room;
  return { id, name, type, wrappedKey, wrappedKeyNonce, wrapperPublicKey: wrappedBy.publicKey };
}

function findActiveMemberships(userId: string) {
  return prisma.roomMembership.findMany({
    where: { userId, bannedAt: null },
    include: roomDetailsToInclude,
    orderBy: { room: { createdAt: "asc" } },
  });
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

  handleSocketEvent(socket, "room:create", createRoomSchema, async ({ type, name, members }) => {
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
      include: roomDetailsToInclude,
    });
    const createdRoom = toClientRoom(membership);

    // tous mes onglets, pas que celui qui a cree
    const userChannelName = getUserChannelName(currentUser.id);
    io.in(userChannelName).socketsJoin(getRoomChannelName(createdRoom.id));
    io.to(userChannelName).emit("room:added", createdRoom);
    await sendPresenceUpdate(io, createdRoom.id);
    sendDashboardToAdmins();

    return createdRoom;
  });

  // a l'ouverture d'un salon : ses membres et ses derniers messages
  handleSocketEvent(socket, "room:join", joinRoomSchema, async ({ roomId }) => {
    await getActiveMembership(roomId, currentUser.id);

    // les plus recents d'abord pour la limite, puis remis dans l'ordre
    const latestMessages = await prisma.message.findMany({
      where: { roomId },
      orderBy: { sentAt: "desc" },
      take: HISTORY_LENGTH,
      include: messageDetailsToInclude,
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
      include: roomDetailsToInclude,
    });

    const invitedChannelName = getUserChannelName(userId);
    const roomChannelName = getRoomChannelName(roomId);
    const member = { id: invitedUser.id, username: invitedUser.username };
    io.in(invitedChannelName).socketsJoin(roomChannelName);
    io.to(invitedChannelName).emit("room:added", toClientRoom(membership));
    io.to(roomChannelName).emit("member:added", { roomId, member });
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
