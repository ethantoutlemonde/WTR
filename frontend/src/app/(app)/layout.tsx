import { Suspense } from "react";
import Navigation from "@/components/Navigation";
import SessionProvider from "@/providers/SessionProvider";

// toutes les pages de ce dossier demandent d'etre connecte
export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <SessionProvider>
      {/* usePathname : sinon le build casse sur les routes dynamiques */}
      <Suspense>
        <Navigation />
      </Suspense>
      {children}
    </SessionProvider>
  );
}
