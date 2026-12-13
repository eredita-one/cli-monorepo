/**
 * Números fiscais (CPF, CNPJ, codice fiscale, partita IVA): validação, normalização,
 * formatação e catálogo.
 *
 * MESMA regra da API (`api-backend/src/modules/people/domain/value-objects/tax-numbers.ts`
 * e `tax-identifier-catalog.ts`), com os mesmos casos de teste. Aqui só serve para avisar
 * mais cedo no formulário: quem decide é a API. Mudou lá → mude aqui. Passaporte NÃO é
 * número fiscal: é um documento da parte (veja `party-documents.ts`).
 */

export const PERSON_TYPES = ["NATURAL_PERSON", "LEGAL_ENTITY"] as const;
export type PersonType = (typeof PERSON_TYPES)[number];

/** Na ordem em que aparecem para escolher: Brasil, depois Itália. */
export const TAX_IDENTIFIER_TYPES = ["CPF", "CNPJ", "CODICE_FISCALE", "PARTITA_IVA"] as const;
export type TaxIdentifierType = (typeof TAX_IDENTIFIER_TYPES)[number];

/** Máximo de números fiscais por parte (um de cada tipo). */
export const MAX_TAX_IDENTIFIERS = 4;
export const MAX_TAX_IDENTIFIER_LENGTH = 30;

const SEPARATORS = /[\s.\-/]/g;

// ─── CPF ──────────────────────────────────────────────────────────────────────

function cpfCheckDigit(base: string): number {
  const firstWeight = base.length + 1;
  let sum = 0;
  for (let i = 0; i < base.length; i++) {
    sum += Number(base[i]) * (firstWeight - i);
  }
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/** CPF com ou sem máscara → 11 dígitos, ou `null` se os dígitos verificadores não batem. */
export function normalizeCpf(value: string): string | null {
  const cpf = value.replace(SEPARATORS, "");
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return null;
  const d1 = cpfCheckDigit(cpf.slice(0, 9));
  const d2 = cpfCheckDigit(cpf.slice(0, 10));
  return cpf.endsWith(`${d1}${d2}`) ? cpf : null;
}

/** `52998224725` → `529.982.247-25`. */
export function formatCpf(cpf: string): string {
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
}

// ─── CNPJ (numérico e alfanumérico) ──────────────────────────────────────────

/*
 * Desde julho de 2026 a Receita Federal emite CNPJ alfanumérico: as 12 primeiras posições
 * aceitam letras maiúsculas e números; os 2 dígitos verificadores continuam numéricos. No
 * cálculo, cada caractere vale o código ASCII menos 48.
 */
const CNPJ_WEIGHTS = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

function cnpjCheckDigit(base: string): number {
  const weights = CNPJ_WEIGHTS.slice(CNPJ_WEIGHTS.length - base.length);
  let sum = 0;
  for (let i = 0; i < base.length; i++) {
    sum += (base.charCodeAt(i) - 48) * weights[i]!;
  }
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/** CNPJ com ou sem máscara → 14 caracteres maiúsculos, ou `null` se inválido. */
export function normalizeCnpj(value: string): string | null {
  const cnpj = value.replace(SEPARATORS, "").toUpperCase();
  if (!/^[0-9A-Z]{12}\d{2}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) {
    return null;
  }
  const d1 = cnpjCheckDigit(cnpj.slice(0, 12));
  const d2 = cnpjCheckDigit(cnpj.slice(0, 13));
  return cnpj.endsWith(`${d1}${d2}`) ? cnpj : null;
}

/** `11222333000181` → `11.222.333/0001-81`. */
export function formatCnpj(cnpj: string): string {
  return `${cnpj.slice(0, 2)}.${cnpj.slice(2, 5)}.${cnpj.slice(5, 8)}/${cnpj.slice(8, 12)}-${cnpj.slice(12)}`;
}

// ─── Codice fiscale e partita IVA (Itália) ────────────────────────────────────
// Mesma regra da API (`api-backend/src/modules/people/domain/value-objects/tax-numbers.ts`).

const CF_PATTERN =
  /^[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/;

/** Valor de cada caractere nas posições ímpares (1ª, 3ª…), pela tabela oficial. */
const CF_ODD: Record<string, number> = {
  "0": 1, "1": 0, "2": 5, "3": 7, "4": 9, "5": 13, "6": 15, "7": 17, "8": 19, "9": 21,
  A: 1, B: 0, C: 5, D: 7, E: 9, F: 13, G: 15, H: 17, I: 19, J: 21, K: 2, L: 4, M: 18,
  N: 20, O: 11, P: 3, Q: 6, R: 8, S: 12, T: 14, U: 16, V: 10, W: 22, X: 25, Y: 24, Z: 23,
};
const cfEven = (char: string) => (/\d/.test(char) ? Number(char) : char.charCodeAt(0) - 65);
const OMOCODIA = "LMNPQRSTUV";
const cfDigit = (char: string) => (/\d/.test(char) ? Number(char) : OMOCODIA.indexOf(char));

/**
 * Codice fiscale de pessoa física (equivalente italiano do CPF): 16 caracteres, com o
 * caractere de controle; aceita a omocodia (dígitos trocados por letras).
 */
export function normalizeCodiceFiscale(value: string): string | null {
  const cf = value.replace(/\s/g, "").toUpperCase();
  if (!CF_PATTERN.test(cf)) return null;
  const day = cfDigit(cf[9]!) * 10 + cfDigit(cf[10]!);
  if (!((day >= 1 && day <= 31) || (day >= 41 && day <= 71))) return null;
  let sum = 0;
  for (let i = 0; i < 15; i++) sum += i % 2 === 0 ? CF_ODD[cf[i]!]! : cfEven(cf[i]!);
  return cf[15] === String.fromCharCode(65 + (sum % 26)) ? cf : null;
}

/** Partita IVA (equivalente italiano do CNPJ): 11 dígitos com o dígito de controle. */
export function normalizePartitaIva(value: string): string | null {
  const piva = value.replace(/\s/g, "").toUpperCase().replace(/^IT/, "");
  if (!/^\d{11}$/.test(piva) || /^0{11}$/.test(piva)) return null;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const digit = Number(piva[i]);
    if (i % 2 === 0) sum += digit;
    else sum += digit * 2 > 9 ? digit * 2 - 9 : digit * 2;
  }
  return Number(piva[10]) === (10 - (sum % 10)) % 10 ? piva : null;
}

// ─── Catálogo ─────────────────────────────────────────────────────────────────

export type TaxIdentifierRule = {
  partyType: PersonType;
  /** País do número (fixo por tipo). */
  country: string;
  /** Mascarado e só alterável com a permissão de dados sensíveis. */
  sensitive: boolean;
  /** Ordem de exibição (menor primeiro): o primeiro é o "número principal" da tela. */
  priority: number;
  /** Regra devolvida quando o valor é inválido (o mesmo nome da API). */
  invalidConstraint: "isCpf" | "isCnpj" | "isCodiceFiscale" | "isPartitaIva";
  normalize(value: string): string | null;
  format(value: string): string;
};

/** Espelho do catálogo de números fiscais da API. */
export const TAX_IDENTIFIER_CATALOG: Record<TaxIdentifierType, TaxIdentifierRule> = {
  CPF: {
    partyType: "NATURAL_PERSON",
    country: "BR",
    sensitive: true,
    priority: 1,
    invalidConstraint: "isCpf",
    normalize: normalizeCpf,
    format: formatCpf,
  },
  CNPJ: {
    partyType: "LEGAL_ENTITY",
    country: "BR",
    sensitive: false,
    priority: 1,
    invalidConstraint: "isCnpj",
    normalize: normalizeCnpj,
    format: formatCnpj,
  },
  CODICE_FISCALE: {
    partyType: "NATURAL_PERSON",
    country: "IT",
    sensitive: true,
    priority: 2,
    invalidConstraint: "isCodiceFiscale",
    normalize: normalizeCodiceFiscale,
    format: (value) => value,
  },
  PARTITA_IVA: {
    partyType: "LEGAL_ENTITY",
    country: "IT",
    sensitive: false,
    priority: 2,
    invalidConstraint: "isPartitaIva",
    normalize: normalizePartitaIva,
    format: (value) => value,
  },
};

/**
 * Tipos que podem ser adicionados: os do tipo de pessoa, sem os que já existem (um de cada
 * por parte) e, sem a permissão de dados sensíveis, sem os sensíveis.
 */
export function availableTaxIdentifierTypes(
  personType: PersonType,
  existing: readonly TaxIdentifierType[],
  canChangeSensitive: boolean,
): TaxIdentifierType[] {
  return TAX_IDENTIFIER_TYPES.filter((type) => {
    const rule = TAX_IDENTIFIER_CATALOG[type];
    if (rule.partyType !== personType) return false;
    if (rule.sensitive && !canChangeSensitive) return false;
    return !existing.includes(type);
  });
}

/** Os números na ordem de exibição do catálogo. */
export function sortTaxIdentifiers<T extends { type: TaxIdentifierType }>(list: readonly T[]): T[] {
  return [...list].sort(
    (a, b) => TAX_IDENTIFIER_CATALOG[a.type].priority - TAX_IDENTIFIER_CATALOG[b.type].priority,
  );
}

/** O número que a tela mostra primeiro (como `mainTaxIdentifier` da API). */
export function mainTaxIdentifier<T extends { type: TaxIdentifierType }>(list: readonly T[]): T | null {
  return sortTaxIdentifiers(list)[0] ?? null;
}
