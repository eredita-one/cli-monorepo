"use client";

import { useRouter } from "next/navigation";
import { Fragment, type ReactNode } from "react";

/**
 * Recomeça o conteúdo a cada entrada na página por navegação (menu, link, `router.push`).
 *
 * Com Cache Components o Next esconde a página ao sair (`<Activity>`) em vez de desmontá-la,
 * e a volta traria o estado da visita anterior: campos digitados, etapa, mensagens. Para
 * telas de criação ("Novo …"), que devem abrir vazias, a `key` em `bfcacheId` remonta tudo
 * numa navegação nova e mantém o rascunho só no voltar/avançar do navegador.
 */
export function FreshOnNavigation({ children }: { children: ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}
