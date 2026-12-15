import type { Relationship } from "@/lib/clients-api";

/** Seções da aba, na ordem em que aparecem (o vínculo é visto do lado do cliente). */
export const RELATIONSHIP_GROUPS = [
  "parents",
  "grandparents",
  "siblings",
  "auncles",
  "children",
  "grandchildren",
  "niblings",
  "union",
  "previousUnions",
  "guardians",
  "wards",
  "representatives",
  "represented",
] as const;
export type RelationshipGroup = (typeof RELATIONSHIP_GROUPS)[number];

function groupOf(item: Relationship): RelationshipGroup {
  switch (item.relation) {
    case "PARENT":
      return "parents";
    case "GRANDPARENT":
      return "grandparents";
    case "SIBLING":
      return "siblings";
    case "AUNT_UNCLE":
      return "auncles";
    case "CHILD":
      return "children";
    case "GRANDCHILD":
      return "grandchildren";
    case "NIECE_NEPHEW":
      return "niblings";
    case "SPOUSE":
      // União encerrada (com data de fim) vai para as anteriores.
      return item.current ? "union" : "previousUnions";
    case "GUARDIAN":
      return "guardians";
    case "WARD":
      return "wards";
    case "REPRESENTATIVE":
      return "representatives";
    case "REPRESENTED":
      return "represented";
  }
}

/** Fim mais recente primeiro; sem fim (vigente) antes de tudo. A API já manda as mais antigas primeiro. */
function byValidity(a: Relationship, b: Relationship) {
  if (a.current !== b.current) return a.current ? -1 : 1;
  return (b.details.endDate ?? "").localeCompare(a.details.endDate ?? "");
}

/** Agrupa as relações por vínculo, sem as seções vazias. */
export function groupRelationships(items: readonly Relationship[]) {
  const groups = new Map<RelationshipGroup, Relationship[]>();
  for (const item of items) {
    const key = groupOf(item);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return RELATIONSHIP_GROUPS.flatMap((key) => {
    const list = groups.get(key);
    return list ? [{ key, items: [...list].sort(byValidity) }] : [];
  });
}
