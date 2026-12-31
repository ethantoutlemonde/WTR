import { Suspense } from "react";
import ConnectionBanner from "@/components/ConnectionBanner";
import Navigation from "@/components/Navigation";
import RoomsProvider from "@/providers/RoomsProvider";
import SessionProvider from "@/providers/SessionProvider";
import SocketProvider from "@/providers/SocketProvider";

// toutes les pages de ce dossier demandent d'etre connecte
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SessionProvider>
      <SocketProvider>
        <RoomsProvider>
          {/* usePathname : sinon le build casse sur les routes dynamiques */}
          <Suspense>
            <Navigation />
          </Suspense>
          <ConnectionBanner />
          {children}
        </RoomsProvider>
      </SocketProvider>
    </SessionProvider>
  );
}
