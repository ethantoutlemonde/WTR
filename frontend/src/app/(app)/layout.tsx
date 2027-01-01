import { Suspense } from "react";
import ConnectionBanner from "@/components/ConnectionBanner";
import Navigation from "@/components/Navigation";
import NotificationToasts from "@/components/NotificationToasts";
import RoomsProvider from "@/providers/RoomsProvider";
import SessionProvider from "@/providers/SessionProvider";
import SocketProvider from "@/providers/SocketProvider";
import StreamProvider from "@/providers/StreamProvider";

// toutes les pages de ce dossier demandent d'etre connecte
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SessionProvider>
      <StreamProvider>
        <SocketProvider>
          <RoomsProvider>
            {/* usePathname : sinon le build casse sur les routes dynamiques */}
            <Suspense>
              <Navigation />
              <NotificationToasts />
            </Suspense>
            <ConnectionBanner />
            {children}
          </RoomsProvider>
        </SocketProvider>
      </StreamProvider>
    </SessionProvider>
  );
}
