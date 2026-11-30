import type { ReactNode } from "react";

/** Seção do formulário de cadastro (título, descrição e campos), no card do painel. */
export function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-line bg-white p-5 shadow-[0_2px_7px_rgb(21_55_41/0.02)]">
      <h2 className="text-base font-semibold text-ink">{title}</h2>
      {description ? <div className="mt-0.5 text-[13px] text-ink-muted">{description}</div> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}
