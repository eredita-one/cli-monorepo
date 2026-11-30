"use client";

import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { PortalContainerContext } from "./form/portal-container";

/**
 * Modal do painel sobre o `<dialog>` nativo (foco preso, Esc fecha, fundo escurecido),
 * controlado por `open`. Os popups dos campos dentro dele se abrem no próprio diálogo
 * (`PortalContainerContext`); senão apareceriam atrás.
 */
export function ModalDialog({
  open,
  onClose,
  title,
  description,
  closeLabel,
  size = "md",
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  closeLabel: string;
  size?: "sm" | "md" | "lg";
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const width = { sm: "28rem", md: "36rem", lg: "46rem" }[size];

  return (
    <dialog
      ref={(element) => {
        dialogRef.current = element;
        setContainer(element);
      }}
      aria-labelledby={titleId}
      // Esc e o "x" fecham pelo evento nativo; o estado de quem usa acompanha.
      onClose={onClose}
      onCancel={(event) => {
        // No Next, o React escuta eventos no `document`: o Esc tratado aqui não fecha
        // também um menu aberto atrás do modal.
        event.stopPropagation();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      style={{ width: `min(${width}, calc(100vw - 2rem))` }}
      className="m-auto max-h-[calc(100dvh-2rem)] overflow-visible rounded-xl border border-line bg-white p-0 text-ink shadow-[0_24px_60px_rgb(16_44_32/0.22)] backdrop:bg-brand-950/45"
    >
      <PortalContainerContext.Provider value={container}>
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <div className="flex items-start justify-between gap-3 border-b border-line-soft py-4 pr-3 pl-5">
            <div className="min-w-0">
              <h2 id={titleId} className="text-base font-semibold">
                {title}
              </h2>
              {description ? (
                <div className="mt-0.5 text-[13px] text-ink-muted">{description}</div>
              ) : null}
            </div>
            <button
              type="button"
              aria-label={closeLabel}
              onClick={() => dialogRef.current?.close()}
              className="grid size-8 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-canvas hover:text-ink"
            >
              <X aria-hidden className="size-4" />
            </button>
          </div>
          <div className="overflow-y-auto px-5 pt-4 pb-5">{open ? children : null}</div>
        </div>
      </PortalContainerContext.Provider>
    </dialog>
  );
}
