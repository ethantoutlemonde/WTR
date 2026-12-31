"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { API_URL } from "@/lib/api";
import { addMissingById } from "@/lib/lists";
import type { News } from "@/lib/types";

const RETRY_DELAY_IN_MILLISECONDS = 3000;

type StreamContextValue = {
  // null tant que la liste est pas arrivee
  newsList: News[] | null;
};

const StreamContext = createContext<StreamContextValue | null>(null);

export function useStream() {
  const streamContext = useContext(StreamContext);
  if (!streamContext) {
    throw new Error("useStream doit etre utilise sous StreamProvider");
  }
  return streamContext;
}

// le flux SSE, un seul par onglet : ici c'est que le serveur qui parle
export default function StreamProvider({ children }: { children: ReactNode }) {
  const [newsList, setNewsList] = useState<News[] | null>(null);

  useEffect(() => {
    let eventSource: EventSource;
    let retryTimer: ReturnType<typeof setTimeout>;

    // envoyee a chaque ouverture du flux, donc on remplace tout
    function handleNewsList(event: MessageEvent<string>) {
      setNewsList(JSON.parse(event.data));
    }
    function handlePublishedNews(event: MessageEvent<string>) {
      const publishedNews: News = JSON.parse(event.data);
      // en tete, et sans doublon
      setNewsList((currentNews) => currentNews && addMissingById([publishedNews], currentNews));
    }

    function openStream() {
      eventSource = new EventSource(`${API_URL}/api/stream`, { withCredentials: true });
      eventSource.addEventListener("news:list", handleNewsList);
      eventSource.addEventListener("news:new", handlePublishedNews);
      eventSource.onerror = () => {
        // il retente tout seul, sauf quand la reponse est pas un 200 (502 pendant un redemarrage)
        if (eventSource.readyState === EventSource.CLOSED) {
          retryTimer = setTimeout(openStream, RETRY_DELAY_IN_MILLISECONDS);
        }
      };
    }

    openStream();

    // au logout ce provider disparait, on ferme le flux
    return () => {
      clearTimeout(retryTimer);
      eventSource.close();
      setNewsList(null);
    };
  }, []);

  return <StreamContext value={{ newsList }}>{children}</StreamContext>;
}
