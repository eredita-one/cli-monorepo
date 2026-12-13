import type { Locale } from "@repo/i18n/config";
import { sharedMessages } from "@repo/i18n/messages";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/auth";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { canManagePortfolio, canViewClientAudit, canViewClientDocuments, canViewRelationships } from "@/lib/access";
import { clientsApi } from "@/lib/clients-api";
import { load } from "@/lib/server";
import { loadClient } from "./client-data";
import { ClientHeader } from "./client-header";
import { ClientTabs, ClientTabsFallback } from "./client-tabs";

/**
 * Ficha do cliente com abas (a visão 360°): o cabeçalho e a barra de abas ficam aqui; cada
 * aba é uma página (`page.tsx` = Dados, `documents/` = repositório de arquivos, `audit/` (auditoria),
 * e `[tab]` para as que ainda estão em desenvolvimento). A ficha é buscada uma vez por
 * requisição (`loadClient`).
 */
export default async function ClientLayout({ children, params }: LayoutProps<"/[lang]/clients/[id]">) {
  const locale = await getLocale();
  return (
    <div className="space-y-5">
      <Suspense fallback={<HeaderSkeleton label={sharedMessages[locale].shell.loading} />}>
        <ClientFrame locale={locale} params={params} />
      </Suspense>
      {children}
    </div>
  );
}

async function ClientFrame({ locale, params }: { locale: Locale; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [user, dict, result] = await Promise.all([requireUser(), getDictionary(), loadClient(id)]);
  if ("error" in result) {
    if (result.error === "not-found") notFound();
    // Sem permissão: a aba mostra o aviso; aqui não há o que exibir.
    return null;
  }
  const client = result.data;
  const tabs = {
    base: `/${locale}/clients/${client.id}`,
    labels: dict.clients.tabs,
    // Abas com permissão própria só aparecem para quem a tem.
    hidden: [
      ...(canViewClientDocuments(user) ? [] : (["documents"] as const)),
      ...(canViewRelationships(user) ? [] : (["relationships"] as const)),
      ...(canViewClientAudit(user) ? [] : (["audit"] as const)),
    ],
  };
  // Consultores elegíveis só para quem gerencia a carteira; se a lista falhar, o seletor vem vazio.
  const portfolio = canManagePortfolio(user)
    ? { consultants: await load(() => clientsApi.consultants()).then((list) => ("data" in list ? list.data : [])) }
    : undefined;
  return (
    <div className="space-y-4">
      <ClientHeader client={client} locale={locale} t={dict.clients} errors={dict.errors} portfolio={portfolio} />
      {/* `usePathname` nas rotas com [id] precisa de <Suspense> (Cache Components). */}
      <Suspense fallback={<ClientTabsFallback {...tabs} />}>
        <ClientTabs {...tabs} />
      </Suspense>
    </div>
  );
}

function HeaderSkeleton({ label }: { label: string }) {
  return (
    <div role="status" aria-label={label} className="animate-pulse space-y-4">
      <div className="flex items-center gap-4 rounded-xl border border-line bg-white p-5">
        <span className="size-14 rounded-xl bg-line" />
        <span className="flex flex-1 flex-col gap-2">
          <span className="h-3 w-24 rounded bg-line" />
          <span className="h-6 w-1/3 rounded bg-line" />
          <span className="h-3.5 w-1/2 rounded bg-line" />
        </span>
      </div>
      <div className="flex gap-4 border-b border-line pb-3">
        {[56, 80, 72, 64, 60, 64, 48, 56].map((width, index) => (
          <span key={index} className="h-4 rounded bg-line" style={{ width }} />
        ))}
      </div>
    </div>
  );
}
