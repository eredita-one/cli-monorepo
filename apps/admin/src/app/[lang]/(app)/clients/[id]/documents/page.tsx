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
  canAttachClientDocuments,
  canChangeSensitiveClientData,
  canRemoveClientDocuments,
  canViewClientDocuments,
} from "@/lib/access";
import { clientsApi } from "@/lib/clients-api";
import { load } from "@/lib/server";
import { DocumentsBrowser } from "./documents-browser";

export async function generateMetadata(): Promise<Metadata> {
  const dict = await getDictionary();
  return { title: `${dict.clients.tabs.documents} · ${dict.clients.title}` };
}

/**
 * Aba "Documentos": os documentos da parte (tipo, dados de emissão como número, emissor e
 * validade, e um ou mais arquivos). Permissões próprias: ver (`admin.documents.view`), enviar e
 * editar (`.attach`), remover (`.remove`). Os documentos de identificação (CPF, codice
 * fiscale…) ficam na aba Dados.
 */
export default async function ClientDocumentsPage({ params }: PageProps<"/[lang]/clients/[id]/documents">) {
  const locale = await getLocale();
  return (
    <Suspense fallback={<TableSkeleton label={sharedMessages[locale].shell.loading} rows={4} columns={4} />}>
      <ClientDocuments locale={locale} params={params} />
    </Suspense>
  );
}

async function ClientDocuments({ locale, params }: { locale: Locale; params: Promise<{ id: string }> }) {
  const [{ id }, user, dict] = await Promise.all([params, requireUser(), getDictionary()]);
  // A aba nem aparece sem a permissão; o endereço digitado mostra o aviso.
  if (!canViewClientDocuments(user)) return <Notice>{dict.common.noPermission}</Notice>;

  const result = await load(() => clientsApi.documents({ clientId: id }));
  if ("error" in result) {
    if (result.error === "not-found") notFound();
    return <Notice>{dict.common.noPermission}</Notice>;
  }

  return (
    <DocumentsBrowser
      subject={{ clientId: id }}
      documents={result.data}
      locale={locale}
      systemLabel={dict.common.system}
      t={dict.clients}
      errors={dict.errors}
      canAttach={canAttachClientDocuments(user)}
      canRemove={canRemoveClientDocuments(user)}
      canSensitive={canChangeSensitiveClientData(user)}
      treeLabels={sharedMessages[locale].shell.tree}
    />
  );
}
