"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import Button from "@/components/Button";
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
      {links.map(({ href, label }) => (
        <Link key={href} href={href} className={pathname === href ? "font-semibold text-accent" : "hover:text-accent"}>
          {label}
        </Link>
      ))}
      <span className="ml-auto text-sm">{currentUser.username}</span>
      <Button onClick={logout}>Se déconnecter</Button>
    </nav>
  );
}
