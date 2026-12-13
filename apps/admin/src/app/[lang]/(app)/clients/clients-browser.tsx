"use client";

import { format } from "@repo/i18n/format";
import { initialsOf, SectionCard } from "@repo/ui/dashboard/blocks";
import { buttonClass, tableClass } from "@repo/ui/dashboard/styles";
import {
  DEFAULT_PAGE_SIZE,
  FilterPanel,
  FilterSelect,
  IdentityCell,
  SearchField,
  TableEmpty,
  TableFooter,
  TableToolbar,
  TagBadge,
} from "@repo/ui/dashboard/table-kit";
import { CLIENT_INTEREST_TYPES, type ClientInterest } from "@repo/validation/clients";
import { countryName, countryOptions } from "@repo/validation/countries";
import { formatPhone } from "@repo/validation/phones";
import { ArrowDownUp, Filter, Lock } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useState, useTransition } from "react";
import type { ClientListItem, Consultant } from "@/lib/clients-api";
import { StatusBadge } from "./_components/status-badge";
import type { ClientsText } from "./_components/types";

export type ClientFilters = {
  q: string;
  type: "" | "NATURAL_PERSON" | "LEGAL_ENTITY";
  country: string;
  sort: "name" | "recent";
  /** `ACTIVE` é o padrão da lista e não vai ao endereço. */
  status: "ACTIVE" | "INACTIVE" | "ALL";
  /** Id do consultor ("" = todos). */
  consultant: string;
  interest: "" | ClientInterest;
};

/**
 * Lista de clientes no estilo da carteira. Paginação, busca e filtros são da API: aqui só
 * mudamos o endereço, e o servidor busca a página (o "voltar" do navegador funciona).
 */
export function ClientsBrowser({
  locale,
  rows,
  total,
  page,
  pageSize,
  perPageLabel,
  filters,
  consultants,
  canCreate,
  t,
}: {
  locale: string;
  rows: ClientListItem[];
  total: number;
  page: number;
  pageSize: number;
  perPageLabel: string;
  filters: ClientFilters;
  consultants: Consultant[];
  canCreate: boolean;
  t: ClientsText;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const [search, setSearch] = useState(filters.q);
  const [filterOpen, setFilterOpen] = useState(
    () => !!(filters.type || filters.country || filters.status !== "ACTIVE" || filters.consultant || filters.interest),
  );
  const countries = useMemo(() => countryOptions(locale), [locale]);
  const l = t.list;

  /** Filtro novo ou outros itens por página voltam à página 1; trocar de página entra no histórico. */
  function navigate(changes: Partial<ClientFilters> & { page?: number; size?: number }) {
    const next = { ...filters, page: 1, size: pageSize, ...changes };
    const params = new URLSearchParams();
    if (next.q) params.set("q", next.q);
    if (next.type) params.set("type", next.type);
    if (next.country) params.set("country", next.country);
    if (next.status !== "ACTIVE") params.set("status", next.status);
    if (next.consultant) params.set("consultant", next.consultant);
    if (next.interest) params.set("interest", next.interest);
    if (next.sort === "recent") params.set("sort", "recent");
    if (next.size !== DEFAULT_PAGE_SIZE) params.set("size", String(next.size));
    if (next.page > 1) params.set("page", String(next.page));
    const url = params.size > 0 ? `${pathname}?${params}` : pathname;
    startTransition(() => {
      if (changes.page !== undefined) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    });
  }

  // A busca vai à API só depois de uma pausa na digitação.
  const searchNow = useEffectEvent((value: string) => {
    if (value !== filters.q) navigate({ q: value });
  });
  useEffect(() => {
    const timer = setTimeout(() => searchNow(search.trim()), 350);
    return () => clearTimeout(timer);
  }, [search]);

  const clear = () => {
    setSearch("");
    navigate({ q: "", type: "", country: "", status: "ACTIVE", consultant: "", interest: "" });
  };

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(page * pageSize, total);
  const activeFilters = [
    filters.type,
    filters.country,
    filters.status !== "ACTIVE",
    filters.consultant,
    filters.interest,
  ].filter(Boolean).length;
  const filtering = activeFilters > 0 || filters.q !== "";
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: "short" });

  const href = (row: ClientListItem) => `/${locale}/clients/${row.id}`;
  const identity = (row: ClientListItem) => (
    <IdentityCell
      initials={initialsOf(row.name)}
      title={row.name}
      subtitle={row.tradeName ?? row.email ?? undefined}
      href={href(row)}
    />
  );
  const taxIdentifier = (row: ClientListItem) =>
    row.mainTaxIdentifier ? (
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
        <span className="text-[11px] font-semibold text-ink-faint">{t.taxIdentifierTypes[row.mainTaxIdentifier.type]}</span>
        <span className="font-mono text-[12px] text-ink-soft">{row.mainTaxIdentifier.value}</span>
        {row.mainTaxIdentifier.masked ? <Lock aria-label={t.values.restricted} className="size-3 text-ink-faint" /> : null}
      </span>
    ) : (
      <span className="text-ink-faint">—</span>
    );
  const consultant = (row: ClientListItem) =>
    row.consultant ? (row.consultant.name ?? t.sheet.formerConsultant) : <span className="text-ink-faint">—</span>;
  const location = (row: ClientListItem) =>
    [row.city, row.country ? countryName(row.country, locale) : null].filter(Boolean).join(" · ") || "—";

  const empty = filtering ? (
    <TableEmpty
      title={l.noMatch}
      hint={l.noMatchHint}
      action={
        <button type="button" onClick={clear} className="mt-1 font-medium text-brand-700 hover:underline">
          {l.clearFilters}
        </button>
      }
    />
  ) : (
    <TableEmpty
      title={l.empty}
      hint={canCreate ? l.emptyHint : undefined}
      action={
        canCreate ? (
          <Link href={`/${locale}/clients/new`} className={`${buttonClass("primary", "sm")} mt-2`}>
            {t.new}
          </Link>
        ) : undefined
      }
    />
  );

  return (
    <SectionCard>
      <TableToolbar
        search={
          <SearchField label={l.search} placeholder={l.searchPlaceholder} value={search} onChange={setSearch} />
        }
        actions={
          <>
            <button
              type="button"
              aria-expanded={filterOpen}
              onClick={() => setFilterOpen((value) => !value)}
              className={buttonClass("outline", "sm")}
            >
              <Filter aria-hidden />
              {l.filters}
              {activeFilters > 0 ? (
                <span className="grid size-4.5 place-items-center rounded-full bg-brand-700 text-[10px] font-semibold text-white">
                  {activeFilters}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              aria-label={`${l.sortLabel}: ${filters.sort === "recent" ? l.sortByRecent : l.sortByName}`}
              onClick={() => navigate({ sort: filters.sort === "recent" ? "name" : "recent" })}
              className={buttonClass("outline", "sm")}
            >
              <ArrowDownUp aria-hidden />
              {filters.sort === "recent" ? l.sortByRecent : l.sortByName}
            </button>
          </>
        }
      />

      {filterOpen ? (
        <FilterPanel>
          <FilterSelect
            id="clients-status"
            label={l.statusFilter}
            value={filters.status}
            onChange={(status) => navigate({ status: status as ClientFilters["status"] })}
          >
            <option value="ACTIVE">{l.statusOptions.ACTIVE}</option>
            <option value="INACTIVE">{l.statusOptions.INACTIVE}</option>
            <option value="ALL">{l.statusOptions.ALL}</option>
          </FilterSelect>
          <FilterSelect id="clients-consultant" label={l.consultantFilter} value={filters.consultant} onChange={(consultant) => navigate({ consultant })}>
            <option value="">{l.allConsultants}</option>
            {consultants.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
            {/* Consultor do endereço que não é mais elegível: mantém o filtro visível. */}
            {filters.consultant && !consultants.some((item) => item.id === filters.consultant) ? (
              <option value={filters.consultant}>{l.formerConsultant}</option>
            ) : null}
          </FilterSelect>
          <FilterSelect id="clients-interest" label={l.interestFilter} value={filters.interest} onChange={(interest) => navigate({ interest: interest as ClientFilters["interest"] })}>
            <option value="">{l.allInterests}</option>
            {CLIENT_INTEREST_TYPES.map((interest) => (
              <option key={interest} value={interest}>
                {t.interests[interest]}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect id="clients-type" label={l.typeFilter} value={filters.type} onChange={(type) => navigate({ type: type as ClientFilters["type"] })}>
            <option value="">{l.allTypes}</option>
            <option value="NATURAL_PERSON">{t.personTypes.NATURAL_PERSON}</option>
            <option value="LEGAL_ENTITY">{t.personTypes.LEGAL_ENTITY}</option>
          </FilterSelect>
          <FilterSelect id="clients-country" label={l.countryFilter} value={filters.country} onChange={(country) => navigate({ country })}>
            <option value="">{l.allCountries}</option>
            {countries.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </FilterSelect>
          <button type="button" className={buttonClass("ghost", "sm")} onClick={clear}>
            {l.clearFilters}
          </button>
        </FilterPanel>
      ) : null}

      <div aria-busy={pending} className={`transition-opacity ${pending ? "opacity-60" : ""}`}>
        <div className={`${tableClass.wrapper} max-lg:hidden`}>
          <table className={tableClass.table}>
            <thead className={tableClass.head}>
              <tr>
                <th className={tableClass.th}>{l.columns.number}</th>
                <th className={tableClass.th}>{l.columns.client}</th>
                <th className={tableClass.th}>{l.columns.status}</th>
                <th className={tableClass.th}>{l.columns.consultant}</th>
                <th className={tableClass.th}>{l.columns.type}</th>
                <th className={tableClass.th}>{l.columns.taxIdentifier}</th>
                <th className={tableClass.th}>{l.columns.phone}</th>
                <th className={tableClass.th}>{l.columns.location}</th>
                <th className={tableClass.th}>{l.columns.createdAt}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={tableClass.row}>
                  <td className={`${tableClass.td} font-mono text-[12px] whitespace-nowrap`}>{row.number}</td>
                  <td className={tableClass.td}>{identity(row)}</td>
                  <td className={tableClass.td}>
                    <StatusBadge status={row.status} t={t} />
                  </td>
                  <td className={tableClass.td}>{consultant(row)}</td>
                  <td className={tableClass.td}>
                    <TagBadge>{t.personTypesShort[row.type]}</TagBadge>
                  </td>
                  <td className={tableClass.td}>{taxIdentifier(row)}</td>
                  <td className={`${tableClass.td} whitespace-nowrap`}>{row.phone ? formatPhone(row.phone) : "—"}</td>
                  <td className={tableClass.td}>{location(row)}</td>
                  <td className={`${tableClass.td} whitespace-nowrap`}>{dateFormat.format(new Date(row.createdAt))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 ? empty : null}
        </div>

        <div className="grid gap-2 sm:grid-cols-2 lg:hidden">
          {rows.map((row) => (
            <article key={row.id} className="rounded-lg border border-line-soft p-3">
              <div className="flex items-start justify-between gap-2">
                {identity(row)}
                <TagBadge>{t.personTypesShort[row.type]}</TagBadge>
              </div>
              <dl className="mt-2.5 grid gap-2 border-t border-line-soft pt-2.5 text-xs text-ink-soft">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-ink-faint">{l.columns.number}</dt>
                  <dd className="flex items-center gap-2">
                    <span className="font-mono">{row.number}</span>
                    <StatusBadge status={row.status} t={t} />
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-faint">{l.columns.consultant}</dt>
                  <dd className="text-right">{consultant(row)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-faint">{l.columns.taxIdentifier}</dt>
                  <dd>{taxIdentifier(row)}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-faint">{l.columns.phone}</dt>
                  <dd>{row.phone ? formatPhone(row.phone) : "—"}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink-faint">{l.columns.location}</dt>
                  <dd className="text-right">{location(row)}</dd>
                </div>
              </dl>
            </article>
          ))}
          {rows.length === 0 ? <div className="sm:col-span-2">{empty}</div> : null}
        </div>
      </div>

      <TableFooter
        summary={format(l.showing, { from, to, total })}
        page={page - 1}
        pages={pages}
        labels={{ page: format(l.page, { page, pages }), previous: l.previous, next: l.next }}
        onPage={(index) => navigate({ page: index + 1 })}
        pageSize={{ value: pageSize, label: perPageLabel, onChange: (size) => navigate({ size }) }}
      />
    </SectionCard>
  );
}
