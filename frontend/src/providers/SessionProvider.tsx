"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { sendApiRequest } from "@/lib/api";
import { loadPrivateKey, removePrivateKey } from "@/lib/privateKeyStorage";
import type { User } from "@/lib/types";

type Session = { currentUser: User; privateKey: CryptoKey };
type SessionContextValue = Session & { logout: () => Promise<void> };

const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession() {
  const session = useContext(SessionContext);
  if (!session) {
    throw new Error("useSession doit etre utilise sous SessionProvider");
  }
  return session;
}

export default function SessionProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<Session | null>(null);

  const closeSessionAndRedirect = useCallback(async () => {
    // si le back repond pas on redirige quand meme
    await sendApiRequest("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
  }, [router]);

  useEffect(() => {
    let isOutdated = false;

    async function loadSession() {
      const { user } = await sendApiRequest<{ user: User }>("/api/auth/me");
      const privateKey = await loadPrivateKey(user.id);
      if (!privateKey) {
        throw new Error("Pas de cle privee sur ce navigateur");
      }
      if (!isOutdated) {
        setSession({ currentUser: user, privateKey });
      }
    }

    loadSession().catch(() => {
      if (!isOutdated) {
        closeSessionAndRedirect();
      }
    });

    return () => {
      isOutdated = true;
      // next garde le layout en memoire apres un logout : on oublie l'ancien compte
      setSession(null);
    };
  }, [closeSessionAndRedirect]);

  if (!session) {
    return <p className="m-auto">Chargement...</p>;
  }

  const logout = async () => {
    removePrivateKey(session.currentUser.id);
    await closeSessionAndRedirect();
  };

  return <SessionContext value={{ ...session, logout }}>{children}</SessionContext>;
}
