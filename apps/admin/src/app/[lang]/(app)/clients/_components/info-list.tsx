import { RestrictedValue } from "@repo/ui/form";
import type { ReactNode } from "react";

export type InfoItem = {
  label: string;
  value: ReactNode;
  /** Dado sensível que quem vê não pode ver: "Restrito", não "Não informado". */
  restricted?: boolean;
  wide?: boolean;
};

/** Campos de um cartão da ficha em modo leitura. Vazio aparece como "Não informado". */
export function InfoList({
  items,
  emptyLabel,
  restrictedLabel,
}: {
  items: InfoItem[];
  emptyLabel: string;
  restrictedLabel: string;
}) {
  return (
    <dl className="grid gap-x-5 gap-y-3.5 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label} className={`min-w-0 ${item.wide ? "sm:col-span-2" : ""}`}>
          <dt className="text-[11px] font-semibold tracking-[0.06em] text-ink-faint uppercase">{item.label}</dt>
          <dd className="mt-1 text-sm break-words text-ink">
            {item.restricted ? (
              <RestrictedValue label={restrictedLabel} />
            ) : item.value === null || item.value === undefined || item.value === "" ? (
              <span className="text-ink-faint">{emptyLabel}</span>
            ) : (
              item.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
