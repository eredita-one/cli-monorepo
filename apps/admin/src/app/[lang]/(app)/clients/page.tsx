import type { Locale } from "@repo/i18n/config";
import { sharedMessages } from "@repo/i18n/messages";
import { PageHeading } from "@repo/ui/dashboard/blocks";
import { TableSkeleton } from "@repo/ui/dashboard/skeletons";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { parsePageSize } from "@repo/ui/dashboard/table-kit";
import { CLIENT_INTEREST_TYPES } from "@repo/validation/clients";
import { isCountryCode } from "@repo/validation/countries";
import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/auth";
import { Notice } from "@/components/ui";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { canEditClients } from "@/lib/access";
import { clientsApi } from "@/lib/clients-api";
import { load } from "@/lib/server";
import { type ClientFilters, ClientsBrowser } from "./clients-browser";

type SearchParams = Record<string, string | string[] | undefined>;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).clients.title };
}

export default async function ClientsPage({ searchParams }: PageProps<"/[lang]/clients">) {
  const locale = await getLocale();
  const dict = await getDictionary();
  return (
    <div>
      <PageHeading
        kicker={dict.menu.groups.relationship}
        title={dict.clients.title}
        description={dict.clients.intro}
        actions={
          <Suspense fallback={null}>
            <NewClientButton locale={locale} label={dict.clients.new} />
          </Suspense>
        }
      />
      <Suspense fallback={<TableSkeleton label={sharedMessages[locale].shell.loading} />}>
        <ClientsTable locale={locale} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewClientButton({ locale, label }: { locale: Locale; label: string }) {
  if (!canEditClients(await requireUser())) return null;
  return (
    <Link href={`/${locale}/clients/new`} className={buttonClass("primary")}>
      <UserPlus aria-hidden />
      {label}
    </Link>
  );
}

/** Página e filtros vindos do endereço. Valor estranho é ignorado (não vira erro da API). */
function parse(params: SearchParams) {
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value)?.trim() ?? "";
  };
  const page = Number.parseInt(one("page"), 10);
  const type = one("type");
  const country = one("country").toUpperCase();
  const status = one("status").toUpperCase();
  const consultant = one("consultant");
  const interest = one("interest");
  const filters: ClientFilters = {
    q: one("q").slice(0, 100),
    type: type === "NATURAL_PERSON" || type === "LEGAL_ENTITY" ? type : "",
    country: isCountryCode(country) ? country : "",
    sort: one("sort") === "recent" ? "recent" : "name",
    // Sem `status` no endereço, só os ativos (padrão da carteira).
    status: status === "INACTIVE" || status === "ALL" ? status : "ACTIVE",
    consultant: /^[0-9a-f-]{36}$/i.test(consultant) ? consultant.toLowerCase() : "",
    interest: (CLIENT_INTEREST_TYPES as readonly string[]).includes(interest)
      ? (interest as ClientFilters["interest"])
      : "",
  };
  return { page: Number.isFinite(page) && page > 1 ? page : 1, size: parsePageSize(params.size), filters };
}

async function ClientsTable({
  locale,
  searchParams,
}: {
  locale: Locale;
  searchParams: Promise<SearchParams>;
}) {
  const [dict, user] = await Promise.all([getDictionary(), requireUser()]);
  const { page: requested, size, filters } = parse(await searchParams);

  const fetchPage = (page: number) =>
    load(() =>
      clientsApi.list({
        page,
        pageSize: size,
        search: filters.q || undefined,
        type: filters.type || undefined,
        country: filters.country || undefined,
        sort: filters.sort,
        status: filters.status === "ALL" ? undefined : filters.status,
        consultantId: filters.consultant || undefined,
        interest: filters.interest || undefined,
      }),
    );
  const consultants = await load(() => clientsApi.consultants());
  const first = await fetchPage(requested);
  if ("error" in first) {
    return <Notice>{first.error === "forbidden" ? dict.common.noPermission : dict.errors.UNKNOWN}</Notice>;
  }

  let result = first.data;
  let page = requested;
  // Endereço com página além da última (ex.: depois de filtrar): mostra a última.
  const last = Math.max(1, Math.ceil(result.total / size));
  if (page > last) {
    page = last;
    const retry = await fetchPage(last);
    if ("data" in retry) result = retry.data;
  }

  return (
    <ClientsBrowser
      locale={locale}
      rows={result.items}
      total={result.total}
      page={page}
      pageSize={size}
      perPageLabel={sharedMessages[locale].shell.perPage}
      filters={filters}
      consultants={"data" in consultants ? consultants.data : []}
      canCreate={canEditClients(user)}
      t={dict.clients}
    />
  );
}
