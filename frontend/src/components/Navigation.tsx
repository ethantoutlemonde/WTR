"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Button from "@/components/Button";
import NotificationBell from "@/components/NotificationBell";
import { useSession } from "@/providers/SessionProvider";

export default function Navigation() {
  const { currentUser, logout } = useSession();
  const pathname = usePathname();

  const links = [
    { href: "/", label: "Salons" },
    { href: "/news", label: "Actualités" },
  ];
  if (currentUser.role === "ADMIN") {
    links.push({ href: "/admin", label: "Administration" });
  }

  return (
    <nav className="flex flex-wrap items-center gap-4 border-b border-border bg-surface px-4 py-3">
      {links.map(({ href, label }) => {
        // la page d'un salon fait partie de "Salons"
        const isActive = pathname === href || (href === "/" && pathname.startsWith("/rooms/"));
        return (
          <Link key={href} href={href} className={isActive ? "font-semibold text-accent" : "hover:text-accent"}>
            {label}
          </Link>
        );
      })}
      <div className="ml-auto">
        <NotificationBell />
      </div>
      <span className="text-sm">{currentUser.username}</span>
      <Button onClick={logout}>Se déconnecter</Button>
    </nav>
  );
}
