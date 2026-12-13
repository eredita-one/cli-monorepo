import type { Locale } from "@repo/i18n/config";
import { sharedMessages } from "@repo/i18n/messages";
import { TableSkeleton } from "@repo/ui/dashboard/skeletons";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth";
import { Notice } from "@/components/ui";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import {
  canAddRelationships,
  canChangeSensitiveClientData,
  canManageRelationships,
  canViewRelationships,
} from "@/lib/access";
import { clientsApi } from "@/lib/clients-api";
import { load } from "@/lib/server";
import { loadClient } from "../client-data";
import { RelationshipsBrowser } from "./relationships-browser";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: `${dict.clients.tabs.relationships} · ${dict.clients.title}` };
}

/**
 * Aba "Relações": pais, filhos, cônjuge (e uniões anteriores), tutela e representação do
 * cliente. Ver exige `admin.clients.relationships.view`; criar, `.manage` + editar clientes;
 * alterar e remover, `.manage`.
 */
export default async function ClientRelationshipsPage({ params }: PageProps<"/[lang]/clients/[id]/relationships">) {
  const locale = await getLocale();
  return (
    <Suspense fallback={<TableSkeleton label={sharedMessages[locale].shell.loading} rows={3} columns={3} />}>
      <ClientRelationships locale={locale} params={params} />
    </Suspense>
  );
}

async function ClientRelationships({ locale, params }: { locale: Locale; params: Promise<{ id: string }> }) {
  const [{ id }, user, dict] = await Promise.all([params, requireUser(), getDictionary()]);
  // A aba nem aparece sem a permissão; o endereço digitado mostra o aviso.
  if (!canViewRelationships(user)) return <Notice>{dict.common.noPermission}</Notice>;

  const [client, relationships] = await Promise.all([loadClient(id), load(() => clientsApi.relationships(id))]);
  if ("error" in client) {
    if (client.error === "not-found") notFound();
    return <Notice>{dict.common.noPermission}</Notice>;
  }
  if ("error" in relationships) {
    if (relationships.error === "not-found") notFound();
    return <Notice>{dict.common.noPermission}</Notice>;
  }

  return (
    <RelationshipsBrowser
      clientId={id}
      clientType={client.data.type}
      clientPartyId={client.data.partyId}
      relationships={relationships.data}
      locale={locale}
      t={dict.clients}
      errors={dict.errors}
      canAdd={canAddRelationships(user)}
      canManage={canManageRelationships(user)}
      canChangeSensitive={canChangeSensitiveClientData(user)}
    />
  );
}
