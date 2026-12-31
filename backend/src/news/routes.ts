import { Router } from "express";
import { z } from "zod";
import { prisma } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { requireAdmin } from "../middlewares/auth.js";
import { sendToEveryone } from "../stream/streamClients.js";

const LATEST_NEWS_LENGTH = 50;

const publishNewsSchema = z.object({
  title: z.string().trim().min(1, "Le titre est obligatoire").max(100, "Titre : 100 caractères maximum"),
  content: z.string().trim().min(1, "Le contenu est obligatoire").max(5000, "Contenu : 5000 caractères maximum"),
});

const newsDetailsToInclude = { author: { select: { username: true } } } as const;
type NewsWithAuthor = Prisma.NewsGetPayload<{ include: typeof newsDetailsToInclude }>;

// meme format pour news:list et news:new
function toClientNews({ author, ...news }: NewsWithAuthor) {
  return { ...news, authorName: author.username };
}

export async function findLatestNews() {
  const latestNews = await prisma.news.findMany({
    orderBy: { publishedAt: "desc" },
    take: LATEST_NEWS_LENGTH,
    include: newsDetailsToInclude,
  });
  return latestNews.map(toClientNews);
}

export const newsRouter = Router();

newsRouter.post("/", requireAdmin, async (req, res) => {
  const { title, content } = publishNewsSchema.parse(req.body);
  const news = await prisma.news.create({
    data: { title, content, authorId: res.locals.currentUser.id },
    include: newsDetailsToInclude,
  });

  const clientNews = toClientNews(news);
  sendToEveryone("news:new", clientNews);
  res.status(201).json(clientNews);
});
