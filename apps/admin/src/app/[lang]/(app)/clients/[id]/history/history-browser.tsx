"use client";

import { format } from "@repo/i18n/format";
import { FilterSelect, TableEmpty, TableFooter } from "@repo/ui/dashboard/table-kit";
import { Activity, BadgeCheck, FileText, type LucideIcon, MapPin, Paperclip, PencilLine, UserPlus } from "lucide-react";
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
  category,
  systemLabel,
  t,
}: {
  locale: string;
  entries: HistoryEntry[];
  total: number;
  page: number;
  pageSize: number;
  category: HistoryCategory | "";
  /** Quem fez quando foi o próprio sistema (seed). */
  systemLabel: string;
  t: ClientsText;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, startTransition] = useTransition();
  const h = t.history;

  /** Trocar o filtro volta à página 1; trocar de página entra no histórico do navegador. */
  function navigate(changes: { category?: HistoryCategory | ""; page?: number }) {
    const next = { category, page: 1, ...changes };
    const params = new URLSearchParams();
    if (next.category) params.set("category", next.category);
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
        <ol className={`divide-y divide-line-soft ${pending ? "opacity-60" : ""}`}>
          {entries.map((entry) => {
            const event = describeEvent(entry, t, locale);
            const Icon = ICONS[event.kind];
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
                  <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                    <p className="text-sm font-medium break-words text-ink">{event.title}</p>
                    <p className="text-xs whitespace-nowrap text-ink-faint">
                      <time dateTime={entry.occurredAt}>{when.format(new Date(entry.occurredAt))}</time>
                    </p>
                  </div>
                  <p className="text-xs text-ink-muted">{actor}</p>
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
      />
    </section>
  );
}
