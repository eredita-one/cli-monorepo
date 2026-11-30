"use client";

import { type InputHTMLAttributes, useState } from "react";
import { IMaskInput } from "react-imask";
import { fieldClass } from "./field";

/**
 * Máscaras de digitação. O valor enviado vai COM a máscara (`529.982.247-25`): a API e o
 * `@repo/validation` aceitam com ou sem e normalizam.
 */
const MASKS = {
  cpf: { mask: "000.000.000-00" },
  /** CNPJ alfanumérico (desde 07/2026): 12 letras ou números e 2 dígitos verificadores. */
  cnpj: {
    mask: "##.###.###/####-00",
    definitions: { "#": /[0-9A-Za-z]/ },
    prepareChar: (value: string) => value.toUpperCase(),
  },
  /** Codice fiscale (Itália): 16 letras e números, em maiúsculas. */
  codiceFiscale: {
    mask: "################",
    definitions: { "#": /[0-9A-Za-z]/ },
    prepareChar: (value: string) => value.toUpperCase(),
  },
  /** Partita IVA (Itália): 11 dígitos. */
  partitaIva: { mask: "00000000000" },
  /** CEP do Brasil. */
  cep: { mask: "00000-000" },
  /** CAP da Itália. */
  cap: { mask: "00000" },
} as const;

export type MaskKind = keyof typeof MASKS;

export function MaskedInput({
  kind,
  defaultValue,
  invalid,
  className = "",
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "defaultValue" | "value" | "onChange"> & {
  kind: MaskKind;
  defaultValue?: string;
  invalid?: boolean;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  return (
    <IMaskInput
      {...MASKS[kind]}
      {...props}
      value={value}
      onAccept={(next: string) => setValue(next)}
      inputMode={kind === "cnpj" || kind === "codiceFiscale" ? "text" : "numeric"}
      autoComplete="off"
      className={`${fieldClass(invalid)} ${className}`}
    />
  );
}
