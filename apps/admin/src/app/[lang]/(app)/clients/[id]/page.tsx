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
import { loadClient } from "./client-data";
import { PartySheet } from "./party-sheet";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).clients.title };
}

/** Aba "Dados" (o cabeçalho e as abas vêm do layout). */
export default async function ClientDataPage({ params }: PageProps<"/[lang]/clients/[id]">) {
  const locale = await getLocale();
  return (
    <Suspense fallback={<SheetSkeleton label={sharedMessages[locale].shell.loading} header={false} />}>
      <ClientData locale={locale} params={params} />
    </Suspense>
  );
}

async function ClientData({ locale, params }: { locale: Locale; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, dict, result] = await Promise.all([requireUser(), getDictionary(), loadClient(id)]);
  if ("error" in result) {
    if (result.error === "not-found") notFound();
    return <Notice>{dict.common.noPermission}</Notice>;
  }
  return (
    <PartySheet
      subject={{ clientId: result.data.id }}
      party={result.data}
      commercial={result.data.commercial}
      locale={locale}
      t={dict.clients}
      errors={dict.errors}
      canEdit={canEditClients(user)}
      canChangeSensitive={canChangeSensitiveClientData(user)}
    />
  );
}
