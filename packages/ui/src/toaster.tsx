"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { Toaster, toast } from "sonner";
import { FLASH_COOKIE, type FlashMessage } from "./flash-cookie";

export { toast };

/** Lê e apaga a mensagem passageira deixada por uma Server Action antes de redirecionar. */
function takeFlash(): FlashMessage | null {
  const entry = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${FLASH_COOKIE}=`));
  if (!entry) return null;
  document.cookie = `${FLASH_COOKIE}=; Max-Age=0; Path=/; SameSite=Lax`;
  try {
    const value = JSON.parse(decodeURIComponent(entry.slice(FLASH_COOKIE.length + 1)));
    return typeof value?.message === "string" ? value : null;
  } catch {
    return null;
  }
}

/**
 * Snackbar do painel (Sonner), no visual do painel. Fica na moldura: vale para todos os
 * apps e sobrevive à troca de página. Sucesso vai aqui; erro de campo fica embaixo do
 * campo (não some sozinho).
 */
export function DashboardToaster() {
  const pathname = usePathname();

  useEffect(() => {
    const flash = takeFlash();
    if (!flash) return;
    if (flash.tone === "error") toast.error(flash.message);
    else toast.success(flash.message);
  }, [pathname]);

  return (
    <Toaster
      position="top-right"
      closeButton
      duration={5000}
      gap={10}
      toastOptions={{
        classNames: {
          toast:
            "!rounded-xl !border !border-line !bg-white !text-ink !shadow-[0_16px_38px_rgb(16_44_32/0.14)] !font-sans",
          title: "!text-[13px] !font-semibold",
          description: "!text-xs !text-ink-muted",
          success: "[&_[data-icon]]:!text-brand-700",
          error: "!border-red-200 [&_[data-icon]]:!text-red-600",
          closeButton: "!border-line !bg-white !text-ink-muted hover:!text-ink",
        },
      }}
    />
  );
}
