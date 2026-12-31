"use client";

import { useSocket } from "@/providers/SocketProvider";

export default function ConnectionBanner() {
  const { isConnectionLost } = useSocket();

  if (!isConnectionLost) {
    return null;
  }

  return (
    <p role="status" className="bg-danger px-4 py-2 text-center text-sm font-semibold text-background">
      Connexion perdue, reconnexion en cours
    </p>
  );
}
