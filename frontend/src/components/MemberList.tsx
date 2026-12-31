import type { Member } from "@/lib/types";

type MemberListProps = { members: Member[]; onlineUserIds: string[] };

export default function MemberList({ members, onlineUserIds }: MemberListProps) {
  const isOnline = (member: Member) => onlineUserIds.includes(member.id);
  // les connectes en premier, puis par pseudo
  const sortedMembers = [...members].sort(
    (first, second) =>
      Number(isOnline(second)) - Number(isOnline(first)) || first.username.localeCompare(second.username),
  );

  return (
    <ul aria-label="Membres" className="flex flex-wrap gap-2">
      {sortedMembers.map((member) => (
        <li key={member.id} className="flex items-center gap-2 rounded border border-border px-3 py-1 text-sm">
          <span className={`size-2 rounded-full ${isOnline(member) ? "bg-accent" : "bg-border"}`} />
          <span className={isOnline(member) ? "font-semibold" : "opacity-50"}>{member.username}</span>
          <span className="opacity-50">{isOnline(member) ? "en ligne" : "hors ligne"}</span>
        </li>
      ))}
    </ul>
  );
}
