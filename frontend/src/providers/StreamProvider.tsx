"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { API_URL } from "@/lib/api";
import { addMissingById } from "@/lib/lists";
import type { DashboardData, News, UserNotification } from "@/lib/types";

const RETRY_DELAY_IN_MILLISECONDS = 3000;

type StreamContextValue = {
  // null tant que la liste est pas arrivee
  newsList: News[] | null;
  notifications: UserNotification[] | null;
  // arrivees en direct, pas encore affichees jusqu'au bout
  toastNotifications: UserNotification[];
  removeToast: (notificationId: string) => void;
  // toujours null si on est pas admin
  dashboard: DashboardData | null;
};

const StreamContext = createContext<StreamContextValue | null>(null);

export function useStream() {
  const streamContext = useContext(StreamContext);
  if (!streamContext) {
    throw new Error("useStream doit etre utilise sous StreamProvider");
  }
  return streamContext;
}

// "xxx:list" arrive a chaque ouverture du flux et remplace tout, "xxx:new" ajoute en tete
function listenToStreamList<Item extends { id: string }>(
  eventSource: EventSource,
  listName: "news" | "notification",
  setItems: Dispatch<SetStateAction<Item[] | null>>,
) {
  eventSource.addEventListener(`${listName}:list`, (event) => setItems(JSON.parse(event.data)));
  eventSource.addEventListener(`${listName}:new`, (event) => {
    const newItem: Item = JSON.parse(event.data);
    // sans doublon
    setItems((currentItems) => currentItems && addMissingById([newItem], currentItems));
  });
}

// le flux SSE, un seul par onglet : ici c'est que le serveur qui parle
export default function StreamProvider({ children }: { children: ReactNode }) {
  const [newsList, setNewsList] = useState<News[] | null>(null);
  const [notifications, setNotifications] = useState<UserNotification[] | null>(null);
  const [toastNotifications, setToastNotifications] = useState<UserNotification[]>([]);
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);

  const removeToast = useCallback((notificationId: string) => {
    setToastNotifications((currentToasts) => currentToasts.filter((toast) => toast.id !== notificationId));
  }, []);

  useEffect(() => {
    let eventSource: EventSource;
    let retryTimer: ReturnType<typeof setTimeout>;

    // que les nouvelles : avec la liste, tout reviendrait a chaque F5
    function addToast(event: MessageEvent<string>) {
      const newNotification: UserNotification = JSON.parse(event.data);
      setToastNotifications((currentToasts) => [...currentToasts, newNotification]);
    }

    function openStream() {
      eventSource = new EventSource(`${API_URL}/api/stream`, { withCredentials: true });
      listenToStreamList(eventSource, "news", setNewsList);
      listenToStreamList(eventSource, "notification", setNotifications);
      eventSource.addEventListener("notification:new", addToast);
      eventSource.addEventListener("dashboard", (event) => setDashboard(JSON.parse(event.data)));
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
      setNotifications(null);
      setToastNotifications([]);
      setDashboard(null);
    };
  }, []);

  return (
    <StreamContext value={{ newsList, notifications, toastNotifications, removeToast, dashboard }}>
      {children}
    </StreamContext>
  );
}
