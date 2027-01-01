const RECALL_DELAY_IN_MILLISECONDS = 2 * 60_000;

type RecallableMessage = {
  senderId: string;
  sentAt: Date;
  recalledAt: Date | null;
  reads: { user: { username: string } }[];
};

// fonction pure, facile a tester : le motif du refus, ou null si le rappel passe
export function getRecallRefusalReason(message: RecallableMessage, userId: string, now: Date) {
  if (message.senderId !== userId) {
    return "Seul l'auteur peut rappeler ce message";
  }
  if (message.recalledAt) {
    return "Message déjà rappelé";
  }
  // l'auteur a jamais de lecture, donc c'est forcement qqun d'autre
  if (message.reads.length > 0) {
    return `Déjà lu par ${message.reads.map((read) => read.user.username).join(", ")}`;
  }
  if (now.getTime() - message.sentAt.getTime() > RECALL_DELAY_IN_MILLISECONDS) {
    return "Délai de 2 minutes dépassé";
  }
  return null;
}
