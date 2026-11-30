import { Fragment, type ReactNode } from "react";

/** Data sem hora (`AAAA-MM-DD`: nascimento, validade), sem deslocar o dia pelo fuso. */
export function formatCivilDate(locale: string, value: string | null): string | null {
  if (!value) return null;
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(`${value}T00:00:00.000Z`),
  );
}

export function formatDate(locale: string, iso: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(iso));
}

export function formatDateTime(locale: string, iso: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
}

/**
 * Como o `format` de @repo/i18n, mas os valores podem ser elementos (ex.: o nome em
 * negrito): `richFormat("Pertence a {name}.", { name: <strong>Ana</strong> })`.
 */
export function richFormat(template: string, values: Record<string, ReactNode>): ReactNode {
  const parts = template.split(/(\{\w+\})/g);
  return parts.map((part, index) => {
    const key = /^\{(\w+)\}$/.exec(part)?.[1];
    return <Fragment key={index}>{key && key in values ? values[key] : part}</Fragment>;
  });
}

/** Dias até a validade (negativo: vencido), contando em dias UTC. */
export function daysUntil(value: string): number {
  const today = new Date(new Date().toISOString().slice(0, 10)).getTime();
  return Math.round((new Date(value).getTime() - today) / 86_400_000);
}
