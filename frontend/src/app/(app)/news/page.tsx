"use client";

import { useStream } from "@/providers/StreamProvider";

function formatPublicationDate(publishedAt: string) {
  return new Date(publishedAt).toLocaleString("fr-FR", { dateStyle: "long", timeStyle: "short" });
}

export default function NewsPage() {
  const { newsList } = useStream();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4">
      <h1 className="text-2xl font-semibold">Actualités</h1>
      {!newsList && <p>Chargement...</p>}
      {newsList?.length === 0 && <p>Aucune actualité pour le moment.</p>}
      <ul className="flex flex-col gap-2">
        {newsList?.map((news) => (
          <li key={news.id} className="rounded border border-border bg-surface px-4 py-3">
            <h2 className="font-semibold text-accent wrap-anywhere">{news.title}</h2>
            <p className="text-sm opacity-50">
              Par {news.authorName}, le {formatPublicationDate(news.publishedAt)}
            </p>
            <p className="whitespace-pre-wrap wrap-anywhere">{news.content}</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
