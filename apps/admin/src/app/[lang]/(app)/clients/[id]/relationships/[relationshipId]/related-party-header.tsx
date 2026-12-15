import { format } from "@repo/i18n/format";
import { initialsOf, Kicker } from "@repo/ui/dashboard/blocks";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { formatPhone } from "@repo/validation/phones";
import { ArrowLeft, Lock, Mail, Phone, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui";
import type { RelatedParty } from "@/lib/clients-api";
import { relationLabel } from "../../../_components/relation-label";
import { StatusBadge } from "../../../_components/status-badge";
import type { ClientsText } from "../../../_components/types";

/**
 * Cabeçalho da pessoa vinculada: nome, vínculo com o cliente (visto do lado do cliente), número
 * fiscal principal, contatos e, se ela também é cliente, número, situação e link da ficha.
 */
export function RelatedPartyHeader({
  party,
  clientId,
  locale,
  t,
}: {
  party: RelatedParty;
  clientId: string;
  locale: string;
  t: ClientsText;
}) {
  const r = t.relationships;
  const { relationship } = party;
  const natural = party.type === "NATURAL_PERSON";
  const civilName = [party.givenNames, party.familyNames].filter(Boolean).join(" ");
  const support = natural
    ? party.useSocialName && party.socialName && civilName !== party.name
      ? civilName
      : null
    : party.tradeName;

  return (
    <header className="space-y-3">
      <div className="flex flex-col gap-4 rounded-xl border border-line bg-white p-5 sm:flex-row sm:items-center">
        <span
          aria-hidden
          className="grid size-14 shrink-0 place-items-center rounded-xl border border-line bg-[#eff4f0] text-lg font-bold text-brand-700"
        >
          {initialsOf(party.name)}
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <Kicker>{r.page.kicker}</Kicker>
          <h2 className="text-[26px] leading-tight font-semibold tracking-[-0.02em] break-words text-ink">
            {party.name}
          </h2>
          {support ? <p className="text-sm text-ink-muted">{support}</p> : null}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5 text-[13px] text-ink-soft">
            <Badge tone="brand">{relationLabel(t, relationship.relation, party.sex)}</Badge>
            <span className="text-ink-muted">{t.personTypes[party.type]}</span>
            {relationship.client ? (
              <>
                <span className="font-mono font-medium text-ink">
                  {format(r.client.number, { number: relationship.client.number })}
                </span>
                <StatusBadge status={relationship.client.status} t={t} />
                <Link
                  href={`/${locale}/clients/${relationship.client.id}`}
                  className="font-medium text-brand-700 hover:underline"
                >
                  {r.client.open}
                </Link>
              </>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[13px] text-ink-soft">
            {party.mainTaxIdentifier ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-ink-faint">
                  {t.taxIdentifierTypes[party.mainTaxIdentifier.type]}
                </span>
                <span className="font-mono">{party.mainTaxIdentifier.value}</span>
                {party.mainTaxIdentifier.masked ? (
                  <Lock aria-label={t.values.restricted} className="size-3 text-ink-faint" />
                ) : null}
              </span>
            ) : (
              <span className="text-ink-faint">{t.sheet.noTaxIdentifier}</span>
            )}
            {party.email ? (
              <a href={`mailto:${party.email}`} className="inline-flex items-center gap-1.5 hover:text-brand-700">
                <Mail aria-hidden className="size-3.5" />
                {party.email}
              </a>
            ) : null}
            {party.phone ? (
              <a href={`tel:${party.phone}`} className="inline-flex items-center gap-1.5 hover:text-brand-700">
                <Phone aria-hidden className="size-3.5" />
                {formatPhone(party.phone)}
              </a>
            ) : null}
          </div>
        </div>
        <Link
          href={`/${locale}/clients/${clientId}/relationships`}
          className={`${buttonClass("outline", "sm")} sm:self-start`}
        >
          <ArrowLeft aria-hidden />
          {r.page.back}
        </Link>
      </div>

      {party.sensitiveDataVisible ? null : (
        <p className="flex items-start gap-2 rounded-lg border border-gold-200 bg-gold-50 px-3.5 py-2.5 text-[13px] text-ink-muted">
          <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-gold-600" />
          {t.sheet.sensitiveHidden}
        </p>
      )}
    </header>
  );
}
