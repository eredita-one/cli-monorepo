import type { Relation } from "@repo/validation/relationships";
import type { Sex } from "@repo/validation/clients";
import type { ClientsText } from "./types";

/**
 * Rótulo da relação: usa o sexo da pessoa VINCULADA (a que o rótulo descreve), na forma
 * masculina ou feminina; sem sexo informado (ou `OTHER`) cai na forma neutra.
 */
export function relationLabel(t: ClientsText, relation: Relation, sex: Sex | null | undefined) {
  const forms = t.relationships.relations[relation];
  return sex === "MALE" ? forms.MALE : sex === "FEMALE" ? forms.FEMALE : forms.NEUTRAL;
}
