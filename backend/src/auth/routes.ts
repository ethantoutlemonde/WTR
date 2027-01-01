import argon2 from "argon2";
import { Router, type Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { prisma } from "../db.js";
import { NotificationType, type User } from "../generated/prisma/client.js";
import { requireUser } from "../middlewares/auth.js";
import { HttpError } from "../middlewares/error.js";
import { createNotification } from "../notifications/createNotification.js";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  sessionCookieMaxAgeInMilliseconds,
  sessionCookieOptions,
} from "./session.js";

export const authRouter = Router();

const emailAddressSchema = z.string().trim().toLowerCase().pipe(z.email("Email invalide"));

const registerSchema = z.object({
  email: emailAddressSchema,
  username: z
    .string()
    .trim()
    .min(3, "Pseudo : 3 caractères minimum")
    .max(20, "Pseudo : 20 caractères maximum")
    // sinon un pseudo peut imiter l'email de qqun d'autre
    .regex(/^[^@]*$/, "Pseudo : le @ est interdit"),
  password: z.string().min(8, "Mot de passe : 8 caractères minimum"),
  publicKey: z.string().min(1),
  encryptedPrivateKey: z.string().min(1),
  privateKeyNonce: z.string().min(1),
  privateKeySalt: z.string().min(1),
});

const loginSchema = z.object({
  email: emailAddressSchema,
  password: z.string().min(1),
});

// seul endroit qui choisit ce qui sort, jamais le passwordHash
function pickReturnedUserFields({ id, email, username, role, publicKey }: User) {
  return { id, email, username, role, publicKey };
}

function setSessionCookie(res: Response, user: User) {
  res.cookie(SESSION_COOKIE_NAME, createSessionToken(user), {
    ...sessionCookieOptions,
    maxAge: sessionCookieMaxAgeInMilliseconds,
  });
}

authRouter.post("/register", async (req, res) => {
  const { password, ...userData } = registerSchema.parse(req.body);

  if (await prisma.user.findUnique({ where: { email: userData.email } })) {
    throw new HttpError(409, "Cet email est déjà pris");
  }
  if (await prisma.user.findUnique({ where: { username: userData.username } })) {
    throw new HttpError(409, "Ce pseudo est déjà pris");
  }

  const user = await prisma.user.create({
    data: { ...userData, passwordHash: await argon2.hash(password) },
  });

  setSessionCookie(res, user);
  res.status(201).json({ user: pickReturnedUserFields(user) });
});

// seuls les echecs comptent, pour pas se bloquer pendant la demo
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: { error: "Trop de tentatives, réessaie dans 15 minutes" },
});

authRouter.post("/login", loginRateLimiter, async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });

  // meme message dans les 2 cas, pour pas reveler quels emails existent
  if (!user || !(await argon2.verify(user.passwordHash, password))) {
    throw new HttpError(401, "Email ou mot de passe incorrect");
  }

  // les sessions deja ouvertes sont prevenues
  await createNotification(user.id, NotificationType.NEW_LOGIN, {});

  setSessionCookie(res, user);
  res.json({
    user: pickReturnedUserFields(user),
    encryptedPrivateKey: user.encryptedPrivateKey,
    privateKeyNonce: user.privateKeyNonce,
    privateKeySalt: user.privateKeySalt,
  });
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, sessionCookieOptions);
  res.status(204).end();
});

authRouter.get("/me", requireUser, (_req, res) => {
  res.json({ user: pickReturnedUserFields(res.locals.currentUser) });
});
