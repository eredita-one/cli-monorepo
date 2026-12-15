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
    <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
      {/* O rótulo pode se repetir (dois "Genitore"): a chave leva a posição. */}
      {items.map((item, index) => (
        <div key={`${index}-${item.label}`}className={`min-w-0 ${item.wide ? "sm:col-span-2" : ""}`}>
          <dt className="text-[11px] font-medium tracking-[0.08em] text-ink-faint uppercase">{item.label}</dt>
          <dd className="mt-1.5 text-[15px] break-words text-ink">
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

/** Bloco do cartão de dados: título pequeno sob um divisor fino, com os campos embaixo. */
export function ProfileSection({
  title,
  children,
  className = "",
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`border-t border-line-soft pt-5 pb-7 ${className}`}>
      <h3 className="mb-5 text-sm font-medium text-ink-soft">{title}</h3>
      {children}
    </section>
  );
}
