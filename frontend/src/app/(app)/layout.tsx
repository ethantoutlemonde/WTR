import SessionProvider from "@/providers/SessionProvider";

// toutes les pages de ce dossier demandent d'etre connecte
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <SessionProvider>{children}</SessionProvider>;
}
