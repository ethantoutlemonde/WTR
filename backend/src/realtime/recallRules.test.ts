import assert from "node:assert/strict";
import { test } from "node:test";
import { getRecallRefusalReason } from "./recallRules.js";

const now = new Date("2027-01-01T12:00:00Z");
const secondsAgo = (seconds: number) => new Date(now.getTime() - seconds * 1000);
const readBy = (username: string) => ({ user: { username } });
// un message d'alice que son auteur peut encore rappeler
const recallableMessage = { senderId: "alice", sentAt: secondsAgo(30), recalledAt: null, reads: [] };

test("accepte un message recent que personne a lu", () => {
  assert.equal(getRecallRefusalReason(recallableMessage, "alice", now), null);
});

test("accepte encore a 2 minutes pile", () => {
  assert.equal(getRecallRefusalReason({ ...recallableMessage, sentAt: secondsAgo(120) }, "alice", now), null);
});

test("refuse si c'est pas l'auteur", () => {
  assert.equal(getRecallRefusalReason(recallableMessage, "bob", now), "Seul l'auteur peut rappeler ce message");
});

test("refuse un message deja rappele", () => {
  const message = { ...recallableMessage, recalledAt: secondsAgo(10) };
  assert.equal(getRecallRefusalReason(message, "alice", now), "Message déjà rappelé");
});

test("refuse un message lu, avec le nom des lecteurs", () => {
  const message = { ...recallableMessage, reads: [readBy("bob"), readBy("admin")] };
  assert.equal(getRecallRefusalReason(message, "alice", now), "Déjà lu par bob, admin");
});

test("refuse apres 2 minutes", () => {
  const message = { ...recallableMessage, sentAt: secondsAgo(121) };
  assert.equal(getRecallRefusalReason(message, "alice", now), "Délai de 2 minutes dépassé");
});

test("la lecture passe avant le delai", () => {
  const message = { ...recallableMessage, sentAt: secondsAgo(600), reads: [readBy("bob")] };
  assert.equal(getRecallRefusalReason(message, "alice", now), "Déjà lu par bob");
});
