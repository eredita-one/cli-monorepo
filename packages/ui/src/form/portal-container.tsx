"use client";

import { createContext, useContext } from "react";

/**
 * Onde os popups dos campos (seleção, busca de país) se abrem. Fora de um modal, no
 * `body`. Dentro de um `<dialog>` aberto com `showModal()`, no próprio diálogo: ele fica
 * na camada de cima da página, e um popup no `body` apareceria atrás dele.
 */
export const PortalContainerContext = createContext<HTMLElement | null>(null);

export function usePortalContainer(): HTMLElement | undefined {
  return useContext(PortalContainerContext) ?? undefined;
}
