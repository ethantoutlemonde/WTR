"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "@/providers/SessionProvider";

export default function AdminPage() {
  const { currentUser } = useSession();
  const router = useRouter();
  const isAdmin = currentUser.role === "ADMIN";

  // juste du confort, la vraie securite c'est le back qui la fait
  useEffect(() => {
    if (!isAdmin) {
      router.replace("/");
    }
  }, [isAdmin, router]);

  if (!isAdmin) {
    return null;
  }

  return (
    <main className="p-4">
      <h1 className="text-2xl font-semibold">Administration</h1>
    </main>
  );
}
