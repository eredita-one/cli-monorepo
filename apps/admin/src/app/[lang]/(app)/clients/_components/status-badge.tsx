import { Badge } from "@/components/ui";
import type { ClientStatus } from "@/lib/clients-api";
import type { ClientsText } from "./types";

/** Situação do cliente (ativo em verde, inativo neutro). */
export function StatusBadge({ status, t }: { status: ClientStatus; t: ClientsText }) {
  return <Badge tone={status === "ACTIVE" ? "brand" : "neutral"}>{t.statuses[status]}</Badge>;
}
