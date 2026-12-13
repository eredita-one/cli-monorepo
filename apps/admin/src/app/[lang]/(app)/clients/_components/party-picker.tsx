"use client";

import { format } from "@repo/i18n/format";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { fieldClass } from "@repo/ui/form";
import type { PersonType } from "@repo/validation/tax-identifiers";
import { Building2, Search, UserRound } from "lucide-react";
import { useId } from "react";
import { formatCivilDate } from "./format";
import { StatusBadge } from "./status-badge";
import type { ClientsText } from "./types";
import { useCandidateSearch } from "./use-candidate-search";

/** Pessoa escolhida na busca (o que a tela precisa lembrar dela). */
export type PickedParty = { partyId: string; name: string; type: PersonType };

/**
 * Escolha de uma pessoa já cadastrada (clientes ou não) pela busca de candidatos. Mostra
 * número e situação de quem já é cliente. `type`: só esse tipo de pessoa; `excludePartyId`:
 * não oferece a própria pessoa (ex.: o cliente da ficha).
 */
export function PartyPicker({
  locale,
  t,
  type,
  excludePartyId,
  selected,
  onSelect,
  error,
  errorId,
}: {
  locale: string;
  t: ClientsText;
  type?: PersonType;
  excludePartyId?: string;
  selected: PickedParty | null;
  onSelect: (party: PickedParty | null) => void;
  error?: string;
  errorId?: string;
}) {
  const inputId = useId();
  const n = t.newSearch;
  const r = t.relationships.form;
  const { search, setSearch, term, shown } = useCandidateSearch(locale, type ?? "");

  if (selected) {
    const Icon = selected.type === "NATURAL_PERSON" ? UserRound : Building2;
    return (
      <div className="space-y-1.5">
        <p className="text-[13px] font-medium text-ink-soft">{r.selected}</p>
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-brand-100 bg-brand-50/50 px-3.5 py-2.5">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
            <Icon aria-hidden className="size-4 text-brand-700" />
            {selected.name}
          </span>
          <button type="button" onClick={() => onSelect(null)} className={buttonClass("ghost", "sm")}>
            {r.change}
          </button>
        </div>
        {error ? (
          <p id={errorId} className="text-xs text-red-700">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  const items = shown.status === "done" ? shown.items.filter((item) => item.partyId !== excludePartyId) : [];
  return (
    <div className="space-y-2.5">
      <div className="space-y-1.5">
        <label htmlFor={inputId} className="block text-[13px] font-medium text-ink-soft">
          {n.label}
        </label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-faint" />
          <input
            id={inputId}
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={n.placeholder}
            autoComplete="off"
            maxLength={100}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={`${fieldClass(!!error)} pl-9`}
          />
        </div>
        {error ? (
          <p id={errorId} className="text-xs text-red-700">
            {error}
          </p>
        ) : null}
      </div>

      <div aria-live="polite">
        {term.length > 0 && term.length < 2 ? <p className="text-xs text-ink-faint">{n.minChars}</p> : null}
        {shown.status === "loading" ? <p className="text-sm text-ink-muted">{n.searching}</p> : null}
        {shown.status === "error" ? <p className="text-sm text-red-700">{n.error}</p> : null}
        {shown.status === "done" && items.length === 0 ? (
          <div className="rounded-lg border border-line-soft bg-[#f8faf8] px-4 py-3">
            <p className="text-sm font-medium text-ink">{n.none}</p>
            <p className="text-xs text-ink-muted">{n.noneHint}</p>
          </div>
        ) : null}
        {items.length > 0 ? (
          <ul aria-label={n.results} className="divide-y divide-line-soft rounded-lg border border-line">
            {items.map((item) => {
              const born = formatCivilDate(locale, item.birthDate);
              const details = [item.tradeName, born ? format(n.born, { date: born }) : null, item.email].filter(Boolean);
              return (
                <li key={item.partyId} className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
                  <span className="flex min-w-0 flex-col">
                    <strong className="text-sm font-semibold break-words text-ink">{item.name}</strong>
                    <small className="text-xs text-ink-muted">{[t.personTypes[item.type], ...details].join(" · ")}</small>
                    {item.client ? (
                      <small className="mt-1 flex items-center gap-2 text-xs text-ink-soft">
                        <span className="font-mono">{format(n.clientNumber, { number: item.client.number })}</span>
                        <StatusBadge status={item.client.status} t={t} />
                      </small>
                    ) : null}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelect({ partyId: item.partyId, name: item.name, type: item.type })}
                    className={buttonClass("primary", "sm")}
                  >
                    {r.choose}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {shown.status === "done" && shown.total > shown.items.length ? (
          <p className="mt-2 text-xs text-ink-faint">{n.more}</p>
        ) : null}
      </div>
    </div>
  );
}
