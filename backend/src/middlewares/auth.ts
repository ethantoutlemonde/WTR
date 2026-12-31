import type { RequestHandler } from "express";
import { getSessionFromCookieHeader } from "../auth/session.js";
import { prisma } from "../db.js";
import { Role } from "../generated/prisma/client.js";
import { HttpError } from "./error.js";

export async function findCurrentUser(cookieHeader: string | undefined) {
  const session = getSessionFromCookieHeader(cookieHeader);
  // on relit en base : apres un reset le cookie est encore valide mais le compte existe plus
  const currentUser = session && (await prisma.user.findUnique({ where: { id: session.userId } }));
  if (!currentUser) {
    throw new HttpError(401, "Connexion requise");
  }
  return currentUser;
}

export const requireUser: RequestHandler = async (req, res, next) => {
  res.locals.currentUser = await findCurrentUser(req.headers.cookie);
  next();
};

export const requireAdmin: RequestHandler = async (req, res, next) => {
  const currentUser = await findCurrentUser(req.headers.cookie);
  if (currentUser.role !== Role.ADMIN) {
    throw new HttpError(403, "Réservé aux administrateurs");
  }

  res.locals.currentUser = currentUser;
  next();
};
