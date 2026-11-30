import { format } from "@repo/i18n/format";
import type { ClientsText } from "./types";

// Textos do repositório de arquivos (aba Documentos) usados na lista, nas confirmações e
// no histórico. Funções puras: servem ao servidor e ao navegador.

type AttachmentsText = ClientsText["attachments"];

/**
 * Como um documento aparece numa frase: "Histórico escolar (Ensino médio)", só o nome no
 * tipo Outro, só o tipo sem nome. Tipo desconhecido (evento antigo) aparece como veio.
 */
export function attachmentLabel(t: AttachmentsText, kind: unknown, name: unknown): string {
  const label = typeof kind === "string" ? (t.kinds[kind as keyof AttachmentsText["kinds"]] ?? kind) : "";
  const detail = typeof name === "string" && name.trim() ? name.trim() : "";
  if (kind === "OTHER") return detail || label;
  return detail ? `${label} (${detail})` : label;
}

/** "1 arquivo", "3 arquivos" (plural pelas regras do idioma). */
export function fileCountText(t: AttachmentsText, locale: string, count: number): string {
  const form = new Intl.PluralRules(locale).select(count) === "one" ? "one" : "other";
  return format(t.fileCount[form], { count });
}

/** Tamanho no formato do idioma: "820 kB", "1,2 MB". */
export function formatBytes(locale: string, bytes: number): string {
  const [value, unit] =
    bytes >= 1024 * 1024
      ? [bytes / (1024 * 1024), "megabyte"]
      : bytes >= 1024
        ? [bytes / 1024, "kilobyte"]
        : [bytes, "byte"];
  return new Intl.NumberFormat(locale, {
    style: "unit",
    unit,
    unitDisplay: "short",
    maximumFractionDigits: unit === "megabyte" ? 1 : 0,
  }).format(value);
}
