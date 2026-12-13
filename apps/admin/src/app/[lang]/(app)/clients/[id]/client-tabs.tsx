"use client";

import {
  BriefcaseBusiness,
  Clock3,
  FileText,
  Home,
  Landmark,
  type LucideIcon,
  Plane,
  ScrollText,
  Users,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ClientsText } from "../_components/types";
import { CLIENT_TABS, type ClientTabId } from "./tabs";

const ICONS: Record<ClientTabId, LucideIcon> = {
  data: UserRound,
  documents: FileText,
  relationships: Users,
  properties: Home,
  services: BriefcaseBusiness,
  fiscal: Landmark,
  journey: Plane,
  audit: ScrollText,
};

type Props = {
  /** `/{lang}/clients/{id}`. */
  base: string;
  labels: ClientsText["tabs"];
  /** Abas que a pessoa não pode ver (Documentos e Auditoria têm permissão própria). */
  hidden: readonly ClientTabId[];
};

/** Barra de abas da ficha; a aba atual vem do endereço. */
export function ClientTabs(props: Props) {
  const pathname = usePathname();
  return <TabsNav {...props} pathname={pathname} />;
}

/** A mesma barra sem aba marcada, enquanto o endereço não está disponível (fallback do Suspense). */
export function ClientTabsFallback(props: Props) {
  return <TabsNav {...props} pathname={null} />;
}

function TabsNav({ base, labels, hidden, pathname }: Props & { pathname: string | null }) {
  const tabs = CLIENT_TABS.filter((tab) => !hidden.includes(tab.id));
  return (
    // - `relative`: os textos `sr-only` (absolutos) ficam presos à barra com rolagem; sem
    //   isso eles escapam dela e esticam a página no celular.
    // - A linha de baixo é uma sombra interna (não `border-b` + `-mb-px` nas abas): com a
    //   margem negativa o conteúdo passava 1 px da barra e o Windows mostrava a rolagem.
    // - A rolagem lateral continua (celular, trackpad), mas sem a barra visível.
    <nav
      aria-label={labels.label}
      className="relative overflow-x-auto overscroll-x-contain shadow-[inset_0_-1px_0_var(--color-line)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <ul className="flex min-w-max gap-1">
        {tabs.map((tab) => {
          const href = tab.path ? `${base}/${tab.path}` : base;
          // "Dados" só quando o endereço é a própria ficha; as outras, também nas subpáginas.
          const active = pathname !== null && (tab.path ? pathname.startsWith(href) : pathname === href);
          const upcoming = "upcoming" in tab;
          const Icon = ICONS[tab.id];
          return (
            <li key={tab.id}>
              <Link
                href={href}
                title={upcoming ? labels.soon : undefined}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-2 border-b-2 px-3 py-2.5 text-[13px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "border-brand-700 text-brand-800"
                    : `border-transparent hover:border-line hover:text-ink ${upcoming ? "text-ink-faint" : "text-ink-muted"}`
                }`}
              >
                <Icon aria-hidden className="size-4" />
                {labels[tab.id]}
                {upcoming ? (
                  // Ícone discreto em vez de um selo de texto: as 7 abas cabem na largura
                  // do painel. Leitor de tela ouve "Em breve".
                  <>
                    <Clock3 aria-hidden className="size-3 text-ink-faint" />
                    <span className="sr-only">({labels.soon})</span>
                  </>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
