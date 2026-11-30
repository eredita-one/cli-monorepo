import { format } from "@repo/i18n/format";
import { initialsOf, Kicker } from "@repo/ui/dashboard/blocks";
import { formatPhone } from "@repo/validation/phones";
import { Lock, Mail, Phone, ShieldAlert } from "lucide-react";
import Link from "next/link";
import type { Client } from "@/lib/clients-api";
import { formatDate } from "../_components/format";
import type { ClientsText } from "../_components/types";

/**
 * Cabeçalho comum a todas as abas da ficha: nome, nome de apoio (civil ou fantasia), tipo,
 * documento principal, contatos e "cliente desde". Server Component: atualiza junto com o
 * `refresh()` das gravações.
 */
export function ClientHeader({ client, locale, t }: { client: Client; locale: string; t: ClientsText }) {
  const natural = client.type === "NATURAL_PERSON";
  const civilName = [client.givenNames, client.familyNames].filter(Boolean).join(" ");
  const support = natural
    ? client.useSocialName && client.socialName && civilName !== client.name
      ? civilName
      : null
    : client.tradeName;

  return (
    <header className="space-y-3">
      <Link href={`/${locale}/clients`} className="text-[13px] font-medium text-brand-700 hover:underline">
        ← {t.title}
      </Link>
      <div className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5 sm:flex-row sm:items-center">
        <span
          aria-hidden
          className="grid size-14 shrink-0 place-items-center rounded-xl border border-line bg-[#eff4f0] text-lg font-bold text-brand-700"
        >
          {initialsOf(client.name)}
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <Kicker>{t.personTypes[client.type]}</Kicker>
          <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.02em] break-words text-ink">
            {client.name}
          </h1>
          {support ? <p className="text-sm text-ink-muted">{support}</p> : null}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[13px] text-ink-soft">
            {client.primaryDocument ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-ink-faint">
                  {t.documentTypes[client.primaryDocument.type]}
                </span>
                <span className="font-mono">{client.primaryDocument.number}</span>
                {client.primaryDocument.masked ? (
                  <Lock aria-label={t.values.restricted} className="size-3 text-ink-faint" />
                ) : null}
              </span>
            ) : (
              <span className="text-ink-faint">{t.sheet.noPrimaryDocument}</span>
            )}
            {client.email ? (
              <a href={`mailto:${client.email}`} className="inline-flex items-center gap-1.5 hover:text-brand-700">
                <Mail aria-hidden className="size-3.5" />
                {client.email}
              </a>
            ) : null}
            {client.mobilePhone ? (
              <a href={`tel:${client.mobilePhone}`} className="inline-flex items-center gap-1.5 hover:text-brand-700">
                <Phone aria-hidden className="size-3.5" />
                {formatPhone(client.mobilePhone)}
              </a>
            ) : null}
          </div>
        </div>
        <span className="text-xs whitespace-nowrap text-ink-faint sm:self-start">
          {format(t.sheet.clientSince, { date: formatDate(locale, client.createdAt) })}
        </span>
      </div>

      {client.sensitiveDataVisible ? null : (
        <p className="flex items-start gap-2 rounded-lg border border-gold-200 bg-gold-50 px-3.5 py-2.5 text-[13px] text-ink-muted">
          <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-gold-600" />
          {t.sheet.sensitiveHidden}
        </p>
      )}
    </header>
  );
}
