"use client";

import { format } from "@repo/i18n/format";
import { initialsOf } from "@repo/ui/dashboard/blocks";
import { DEFAULT_PAGE_SIZE, FilterSelect, TableEmpty, TableFooter } from "@repo/ui/dashboard/table-kit";
import {
  Activity,
  BadgeCheck,
  FileText,
  type LucideIcon,
  MapPin,
  Paperclip,
  PencilLine,
  Settings,
  UserPlus,
  UserX,
} from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useTransition } from "react";
import type { HistoryEntry } from "@/lib/clients-api";
import { HISTORY_CATEGORIES, type HistoryCategory } from "@/lib/history-categories";
import type { ClientsText } from "../../_components/types";
import { type DescribedEvent, describeEvent } from "./describe-event";

const ICONS: Record<DescribedEvent["kind"], LucideIcon> = {
  created: UserPlus,
  updated: PencilLine,
  role: BadgeCheck,
  document: FileText,
  address: MapPin,
  attachment: Paperclip,
  other: Activity,
};

/** Colunas do evento, do autor e da data: larguras fixas para alinhar de uma linha para outra. */
const COLUMNS = "sm:grid sm:grid-cols-[minmax(0,1fr)_12rem_10.5rem] sm:items-center sm:gap-4";

type ActorKind = "staff" | "removed" | "system";

/** Círculo de quem fez: iniciais da pessoa da equipe; ícone para o sistema ou conta removida. */
function ActorChip({ kind, name }: { kind: ActorKind; name: string }) {
  const Icon = kind === "system" ? Settings : kind === "removed" ? UserX : null;
  return (
    <span
      aria-hidden
      className="grid size-6 shrink-0 place-items-center rounded-full border border-line bg-[#eff4f0] text-[10px] font-bold text-brand-700"
    >
      {Icon ? <Icon className="size-3.5" /> : initialsOf(name)}
    </span>
  );
}

/**
 * Aba "Histórico": eventos do cliente, do mais recente para o mais antigo. Filtro e página
 * ficam no endereço; o servidor busca a página na API (o "voltar" do navegador funciona).
 */
export function HistoryBrowser({
  locale,
  entries,
  total,
  page,
  pageSize,
  perPageLabel,
  category,
  systemLabel,
  t,
}: {
  locale: string;
  entries: HistoryEntry[];
  total: number;
  page: number;
  pageSize: number;
  perPageLabel: string;
  category: HistoryCategory | "";
  /** Quem fez quando foi o próprio sistema (seed). */
  systemLabel: string;
  t: ClientsText;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const h = t.history;

  /**
   * Trocar o filtro ou os itens por página volta à página 1; trocar de página entra no
   * histórico do navegador.
   */
  function navigate(changes: { category?: HistoryCategory | ""; page?: number; size?: number }) {
    const next = { category, page: 1, size: pageSize, ...changes };
    const params = new URLSearchParams();
    if (next.category) params.set("category", next.category);
    if (next.size !== DEFAULT_PAGE_SIZE) params.set("size", String(next.size));
    if (next.page > 1) params.set("page", String(next.page));
    const url = params.size > 0 ? `${pathname}?${params}` : pathname;
    startTransition(() => {
      if (changes.page !== undefined) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    });
  }

  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(page * pageSize, total);
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });

  return (
    <section
      aria-labelledby="client-history-title"
      aria-busy={pending || undefined}
      className="rounded-xl border border-line bg-white px-4 pt-4 pb-1 shadow-[0_2px_7px_rgb(21_55_41/0.02)] sm:px-5 sm:pt-5"
    >
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 id="client-history-title" className="text-xl font-semibold tracking-[-0.01em] text-ink">
            {t.tabs.history}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">{h.intro}</p>
        </div>
        <FilterSelect
          id="client-history-category"
          label={h.filter}
          value={category}
          onChange={(value) => navigate({ category: value as HistoryCategory | "" })}
        >
          <option value="">{h.categories.all}</option>
          {HISTORY_CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {h.categories[item]}
            </option>
          ))}
        </FilterSelect>
      </div>

      {entries.length === 0 ? (
        <TableEmpty title={category ? h.emptyFiltered : h.empty} />
      ) : (
        <>
          {/* Cabeçalho das colunas (só a partir do tablet; o recuo é o do ícone do evento). */}
          <div
            aria-hidden
            className={`hidden border-b border-line-soft pb-2 pl-11 text-[11px] font-semibold tracking-[0.06em] text-ink-faint uppercase ${COLUMNS}`}
          >
            <span>{h.columns.event}</span>
            <span>{h.columns.author}</span>
            <span className="text-right">{h.columns.date}</span>
          </div>
          <ol className={`divide-y divide-line-soft ${pending ? "opacity-60" : ""}`}>
            {entries.map((entry) => {
              const event = describeEvent(entry, t, locale);
              const Icon = ICONS[event.kind];
              const actorKind: ActorKind = !entry.actor ? "system" : entry.actor.name ? "staff" : "removed";
              const actor = entry.actor ? (entry.actor.name ?? h.unknownActor) : systemLabel;
              return (
                <li key={entry.id} className="flex gap-3 py-3.5">
                  <span
                    aria-hidden
                    className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border border-line-soft bg-[#f3f7f4] text-brand-700"
                  >
                    <Icon className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {/* Três colunas: evento, autor e data (no celular, autor e data abaixo do título). */}
                    <div className={`flex flex-col gap-1.5 ${COLUMNS}`}>
                      <p className="text-sm font-medium break-words text-ink">{event.title}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:contents">
                        <p
                          className="inline-flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-ink-soft"
                          title={actor}
                        >
                          <span className="sr-only">{h.by} </span>
                          <ActorChip kind={actorKind} name={actor} />
                          <span className="truncate">{actor}</span>
                        </p>
                        <p className="text-[13px] whitespace-nowrap text-ink-muted sm:text-right">
                          <time dateTime={entry.occurredAt}>{when.format(new Date(entry.occurredAt))}</time>
                        </p>
                      </div>
                    </div>
                    {event.notes.length > 0 ? (
                      <p className="text-xs text-ink-muted">{event.notes.join(" · ")}</p>
                    ) : null}
                    {event.changes.length > 0 ? (
                      <dl className="mt-1 space-y-1 rounded-lg border border-line-soft bg-[#fafbfa] px-3 py-2 text-[13px]">
                        {event.changes.map((change) => (
                          <div key={change.label} className="grid gap-x-3 sm:grid-cols-[minmax(8rem,auto)_1fr]">
                            <dt className="text-ink-faint">{change.label}</dt>
                            <dd className="min-w-0 break-words text-ink-soft">
                              <span className="text-ink-faint">{change.from}</span>
                              <span aria-hidden className="mx-1.5 text-ink-faint">
                                →
                              </span>
                              <span className="sr-only"> → </span>
                              <span className="text-ink">{change.to}</span>
                            </dd>
                          </div>
                        ))}
                      </dl>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </>
      )}

      <TableFooter
        summary={format(h.showing, { from, to, total })}
        page={page - 1}
        pages={pages}
        labels={{
          page: format(h.page, { page, pages }),
          previous: h.previous,
          next: h.next,
        }}
        onPage={(index) => navigate({ page: index + 1 })}
        pageSize={{ value: pageSize, label: perPageLabel, onChange: (size) => navigate({ size }) }}
      />
    </section>
  );
}
