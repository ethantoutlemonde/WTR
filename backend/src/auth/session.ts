import { parseCookie } from "cookie";
import type { CookieOptions } from "express";
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import type { Role, User } from "../generated/prisma/client.js";

export const SESSION_COOKIE_NAME = "session";
const SESSION_DURATION_IN_SECONDS = 8 * 60 * 60;

export const sessionCookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  // pas NODE_ENV : il vaut production meme en docker local, en http
  secure: config.cors.origin.startsWith("https"),
};

export const sessionCookieMaxAgeInMilliseconds = SESSION_DURATION_IN_SECONDS * 1000;

type Session = { userId: string; username: string; role: Role };

export function createSessionToken(user: User) {
  const session: Session = { userId: user.id, username: user.username, role: user.role };
  return jwt.sign(session, config.jwtSecret, { expiresIn: SESSION_DURATION_IN_SECONDS });
}

// prend le header brut pour servir a express et a socket.io
export function getSessionFromCookieHeader(cookieHeader: string | undefined) {
  const sessionToken = parseCookie(cookieHeader ?? "")[SESSION_COOKIE_NAME];
  if (!sessionToken) {
    return null;
  }

  try {
    return jwt.verify(sessionToken, config.jwtSecret) as Session;
  } catch {
    // token expire ou bidouille
    return null;
  }
}
