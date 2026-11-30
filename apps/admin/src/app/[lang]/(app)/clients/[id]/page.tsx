import type { Locale } from "@repo/i18n/config";
import { sharedMessages } from "@repo/i18n/messages";
import { SheetSkeleton } from "@repo/ui/dashboard/skeletons";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth";
import { Notice } from "@/components/ui";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { canChangeSensitiveClientData, canEditClients } from "@/lib/access";
import { clientsApi } from "@/lib/clients-api";
import { load } from "@/lib/server";
import { ClientSheet } from "./client-sheet";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).clients.title };
}

export default async function ClientPage({ params }: PageProps<"/[lang]/clients/[id]">) {
  const locale = await getLocale();
  return (
    <Suspense fallback={<SheetSkeleton label={sharedMessages[locale].shell.loading} />}>
      <ClientDetail locale={locale} params={params} />
    </Suspense>
  );
}

async function ClientDetail({ locale, params }: { locale: Locale; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, dict] = await Promise.all([requireUser(), getDictionary()]);
  const result = await load(() => clientsApi.get(id));
  if ("error" in result) {
    if (result.error === "not-found") notFound();
    return <Notice>{dict.common.noPermission}</Notice>;
  }
  return (
    <ClientSheet
      client={result.data}
      locale={locale}
      t={dict.clients}
      errors={dict.errors}
      canEdit={canEditClients(user)}
      canChangeSensitive={canChangeSensitiveClientData(user)}
    />
  );
}
