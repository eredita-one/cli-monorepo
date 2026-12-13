import type { Locale } from "@repo/i18n/config";
import { sharedMessages } from "@repo/i18n/messages";
import { TableSkeleton } from "@repo/ui/dashboard/skeletons";
import { parsePageSize } from "@repo/ui/dashboard/table-kit";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth";
import { Notice } from "@/components/ui";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { canViewClientAudit } from "@/lib/access";
import { clientsApi } from "@/lib/clients-api";
import { isAuditCategory } from "@/lib/audit-categories";
import { load } from "@/lib/server";
import { AuditLogBrowser } from "./audit-log-browser";

type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: `${dict.clients.tabs.audit} · ${dict.clients.title}` };
}

/** Aba "Auditoria": quem mudou o quê e quando no cliente. Permissão própria (`admin.clients.audit.view`). */
export default async function ClientAuditPage({
  params,
  searchParams,
}: PageProps<"/[lang]/clients/[id]/audit">) {
  const locale = await getLocale();
  return (
    <Suspense fallback={<TableSkeleton label={sharedMessages[locale].shell.loading} rows={6} columns={3} />}>
      <ClientAudit locale={locale} params={params} searchParams={searchParams} />
    </Suspense>
  );
}

/** Busca, filtro, página e itens por página vindos do endereço; valor estranho é ignorado. */
function parse(params: SearchParams) {
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };
  const page = Number.parseInt(one("page"), 10);
  const category = one("category");
  return {
    page: Number.isFinite(page) && page > 1 ? page : 1,
    size: parsePageSize(params.size),
    q: one("q").slice(0, 100),
    category: isAuditCategory(category) ? category : "",
  } as const;
}

async function ClientAudit({
  locale,
  params,
  searchParams,
}: {
  locale: Locale;
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ id }, query, user, dict] = await Promise.all([
    params,
    searchParams.then(parse),
    requireUser(),
    getDictionary(),
  ]);
  // A aba nem aparece sem a permissão; o endereço digitado mostra o aviso.
  if (!canViewClientAudit(user)) return <Notice>{dict.common.noPermission}</Notice>;

  const fetchPage = (page: number) =>
    load(() =>
      clientsApi.auditLog(id, {
        page,
        pageSize: query.size,
        category: query.category || undefined,
        search: query.q || undefined,
      }),
    );
  // Os eventos de consultor só têm ids: os nomes vêm da lista de consultores (sem ela, "ex-consultor").
  const consultants = await load(() => clientsApi.consultants());
  const consultantNames = Object.fromEntries(
    ("data" in consultants ? consultants.data : []).map((item) => [item.id, item.name]),
  );
  const first = await fetchPage(query.page);
  if ("error" in first) {
    if (first.error === "not-found") notFound();
    return <Notice>{dict.common.noPermission}</Notice>;
  }

  let result = first.data;
  let page = query.page;
  // Página além da última (ex.: depois de filtrar): mostra a última.
  const last = Math.max(1, Math.ceil(result.total / query.size));
  if (page > last) {
    page = last;
    const retry = await fetchPage(last);
    if ("data" in retry) result = retry.data;
  }

  return (
    <AuditLogBrowser
      locale={locale}
      entries={result.items}
      total={result.total}
      page={page}
      pageSize={query.size}
      perPageLabel={sharedMessages[locale].shell.perPage}
      search={query.q}
      category={query.category}
      systemLabel={dict.common.system}
      consultantNames={consultantNames}
      t={dict.clients}
    />
  );
}
