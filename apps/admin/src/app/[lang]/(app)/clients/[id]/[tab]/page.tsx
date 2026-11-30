import { sharedMessages } from "@repo/i18n/messages";
import { Kicker, Skeleton } from "@repo/ui/dashboard/blocks";
import { BriefcaseBusiness, Home, Info, Landmark, type LucideIcon, Plane } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { isUpcomingTab, type UpcomingTabId } from "../tabs";

// Abas da ficha que ainda não têm módulo (`upcoming` em ../tabs.ts). As pastas das abas
// prontas (ex.: `documents/`, `history/`) têm prioridade sobre esta rota.

const ICONS: Record<UpcomingTabId, LucideIcon> = {
  properties: Home,
  services: BriefcaseBusiness,
  fiscal: Landmark,
  journey: Plane,
};

export async function generateMetadata({ params }: PageProps<"/[lang]/clients/[id]/[tab]">): Promise<Metadata> {
  const { tab } = await params;
  const dict = await getDictionary();
  return isUpcomingTab(tab) ? { title: `${dict.clients.tabs[tab]} · ${dict.clients.title}` } : {};
}

export default async function UpcomingTabPage({ params }: PageProps<"/[lang]/clients/[id]/[tab]">) {
  const locale = await getLocale();
  return (
    <Suspense fallback={<Skeleton lines={3} label={sharedMessages[locale].shell.loading} />}>
      <UpcomingTab params={params} />
    </Suspense>
  );
}

/** Cartão "em desenvolvimento" da aba, no visual da página "em construção" do painel. */
async function UpcomingTab({ params }: { params: Promise<{ tab: string }> }) {
  const { tab } = await params;
  if (!isUpcomingTab(tab)) notFound();
  const t = (await getDictionary()).clients;
  const Icon = ICONS[tab];

  return (
    <section
      aria-labelledby="upcoming-title"
      className="flex min-h-72 flex-col items-start justify-center rounded-xl border border-line bg-white p-6 sm:p-9"
    >
      <span className="mb-5 grid size-11 place-items-center rounded-xl bg-[#edf4ef] text-brand-700 [&_svg]:size-5">
        <Icon aria-hidden />
      </span>
      <Kicker>{t.upcoming.kicker}</Kicker>
      <h2 id="upcoming-title" className="mt-2 mb-2 text-2xl leading-tight font-semibold tracking-[-0.02em] text-ink">
        {t.tabs[tab]}
      </h2>
      <p className="max-w-xl text-sm leading-relaxed text-ink-muted">{t.upcoming[tab]}</p>
      <p className="mt-5 flex max-w-xl items-start gap-2 rounded-lg border border-line-soft bg-[#f8faf8] px-3.5 py-3 text-[13px] leading-relaxed text-ink-muted">
        <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-faint" />
        {t.upcoming.note}
      </p>
    </section>
  );
}
