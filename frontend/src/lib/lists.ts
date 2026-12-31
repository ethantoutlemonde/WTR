// ajoute ce qui manque, sans doublon
export function addMissingById<Item extends { id: string }>(items: Item[], otherItems: Item[]) {
  const newItems = otherItems.filter((otherItem) => !items.some((item) => item.id === otherItem.id));
  return [...items, ...newItems];
}
