import type { Locale } from "@repo/i18n/config";
import { sharedMessages } from "@repo/i18n/messages";
import { SheetSkeleton, TableSkeleton } from "@repo/ui/dashboard/skeletons";
import { buttonClass } from "@repo/ui/dashboard/styles";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth";
import { Notice } from "@/components/ui";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import {
  canAttachRelatedPartyDocuments,
  canChangeSensitiveClientData,
  canEditRelatedParty,
  canRemoveRelatedPartyDocuments,
  canViewRelatedPartyDocuments,
  canViewRelationships,
} from "@/lib/access";
import { clientsApi } from "@/lib/clients-api";
import { load } from "@/lib/server";
import { DocumentsBrowser } from "../../documents/documents-browser";
import { PartySheet } from "../../party-sheet";
import { loadRelatedParty } from "./related-party-data";
import { RelatedPartyHeader } from "./related-party-header";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: `${dict.clients.tabs.relationships} · ${dict.clients.title}` };
}

/**
 * Pessoa vinculada ao cliente, aberta pela relação: cabeçalho, os mesmos cartões de dados da
 * ficha (sem os dados comerciais) e os documentos dela. Ver exige `admin.clients.relationships.view`;
 * gravar, também `admin.clients.edit`; documentos, as permissões de documentos além de ver as relações.
 */
export default async function RelatedPartyPage({
  params,
}: PageProps<"/[lang]/clients/[id]/relationships/[relationshipId]">) {
  const locale = await getLocale();
  return (
    <Suspense fallback={<SheetSkeleton label={sharedMessages[locale].shell.loading} header={false} />}>
      <RelatedParty locale={locale} params={params} />
    </Suspense>
  );
}

async function RelatedParty({
  locale,
  params,
}: {
  locale: Locale;
  params: Promise<{ id: string; relationshipId: string }>;
}) {
  const [{ id, relationshipId }, user, dict] = await Promise.all([params, requireUser(), getDictionary()]);
  if (!canViewRelationships(user)) return <Notice>{dict.common.noPermission}</Notice>;

  const result = await loadRelatedParty(id, relationshipId);
  if ("error" in result) {
    if (result.error === "not-found") notFound();
    return <Notice>{dict.common.noPermission}</Notice>;
  }
  const t = dict.clients;
  const { party } = result.data;
  if (!party) {
    // Relação removida (ou de outra ficha): aviso claro e o caminho de volta.
    return (
      <div className="space-y-3">
        <Notice>{dict.errors.PARTY_RELATIONSHIP_NOT_FOUND}</Notice>
        <Link href={`/${locale}/clients/${id}/relationships`} className={buttonClass("outline", "sm")}>
          <ArrowLeft aria-hidden />
          {t.relationships.page.back}
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <RelatedPartyHeader party={party} clientId={id} locale={locale} t={t} />
      <PartySheet
        subject={{ clientId: id, relationshipId }}
        party={party}
        locale={locale}
        t={t}
        errors={dict.errors}
        canEdit={canEditRelatedParty(user)}
        canChangeSensitive={canChangeSensitiveClientData(user)}
      />
      {canViewRelatedPartyDocuments(user) ? (
        <section aria-labelledby="related-party-documents" className="space-y-3">
          <h2 id="related-party-documents" className="text-base font-semibold text-ink">
            {t.relationships.page.documents}
          </h2>
          <Suspense fallback={<TableSkeleton label={sharedMessages[locale].shell.loading} rows={3} columns={4} />}>
            <RelatedPartyDocuments locale={locale} clientId={id} relationshipId={relationshipId} />
          </Suspense>
        </section>
      ) : null}
    </div>
  );
}

async function RelatedPartyDocuments({
  locale,
  clientId,
  relationshipId,
}: {
  locale: Locale;
  clientId: string;
  relationshipId: string;
}) {
  const [user, dict, result] = await Promise.all([
    requireUser(),
    getDictionary(),
    load(() => clientsApi.documents({ clientId, relationshipId })),
  ]);
  if ("error" in result) {
    if (result.error === "not-found") notFound();
    return <Notice>{dict.common.noPermission}</Notice>;
  }
  return (
    <DocumentsBrowser
      subject={{ clientId, relationshipId }}
      documents={result.data}
      locale={locale}
      systemLabel={dict.common.system}
      t={dict.clients}
      errors={dict.errors}
      canAttach={canAttachRelatedPartyDocuments(user)}
      canRemove={canRemoveRelatedPartyDocuments(user)}
      canSensitive={canChangeSensitiveClientData(user)}
      treeLabels={sharedMessages[locale].shell.tree}
    />
  );
}
