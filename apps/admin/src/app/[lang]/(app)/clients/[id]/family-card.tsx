"use client";

import { buttonClass } from "@repo/ui/dashboard/styles";
import { ChevronRight, Network } from "lucide-react";
import Link from "next/link";
import type { Relationship } from "@/lib/clients-api";
import { relationLabel } from "../_components/relation-label";
import { ProfileCard } from "../_components/section-card";
import type { ClientsText } from "../_components/types";

/** Pais, avós, irmãos e a união em curso (cônjuge/parceiro): o resumo da família que o cartão mostra. */
export function familyOf(relationships: readonly Relationship[]): Relationship[] {
  return [
    ...relationships.filter((item) => item.relation === "PARENT"),
    ...relationships.filter((item) => item.relation === "GRANDPARENT"),
    ...relationships.filter((item) => item.relation === "SIBLING"),
    ...relationships.filter((item) => item.relation === "SPOUSE" && item.current),
  ];
}

/**
 * Cartão "Família e relações" da aba "Dados" do cliente: pais, avós, irmãos e cônjuge/parceiro
 * atual, cada um com o nome levando à ficha da pessoa vinculada. O rótulo segue o sexo da
 * pessoa vinculada. O resto está na aba "Relações".
 */
export function FamilyCard({
  clientId,
  relationships,
  locale,
  t,
  className,
}: {
  clientId: string;
  relationships: readonly Relationship[];
  locale: string;
  t: ClientsText;
  className?: string;
}) {
  const items = familyOf(relationships);
  return (
    <ProfileCard
      title={t.sections.family}
      className={className}
      actions={
        <Link href={`/${locale}/clients/${clientId}/relationships`} className={buttonClass("ghost", "sm")}>
          <Network aria-hidden />
          {t.actions.viewRelationships}
        </Link>
      }
    >
      {items.length === 0 ? (
        <p className="text-sm text-ink-faint">{t.hints.noFamily}</p>
      ) : (
        <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {items.map((item) => (
            <li key={item.id} className="min-w-0">
              <span className="text-[11px] font-medium tracking-[0.08em] text-ink-faint uppercase">
                {relationLabel(t, item.relation, item.party.sex)}
              </span>
              <p className="mt-1.5">
                <Link
                  href={`/${locale}/clients/${clientId}/relationships/${item.id}`}
                  className="inline-flex items-center gap-1.5 text-[15px] text-ink hover:text-brand-800 hover:underline"
                >
                  {item.party.name}
                  <ChevronRight aria-hidden className="size-4 text-ink-faint" />
                </Link>
              </p>
            </li>
          ))}
        </ul>
      )}
    </ProfileCard>
  );
}
