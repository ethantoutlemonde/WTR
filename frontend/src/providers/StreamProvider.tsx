"use client";

import { useEffect, type ReactNode } from "react";
import { API_URL } from "@/lib/api";

const RETRY_DELAY_IN_MILLISECONDS = 3000;

// le flux SSE, un seul par onglet : ici c'est que le serveur qui parle
export default function StreamProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    let eventSource: EventSource;
    let retryTimer: ReturnType<typeof setTimeout>;

    function openStream() {
      eventSource = new EventSource(`${API_URL}/api/stream`, { withCredentials: true });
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
    };
  }, []);

  return children;
}
