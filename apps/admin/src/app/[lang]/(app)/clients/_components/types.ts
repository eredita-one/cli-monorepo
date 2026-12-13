import type { FieldMetadata, SubmissionResult } from "@conform-to/react";
import type { Dictionary } from "@/i18n/types";
import type { ExistingClient, PossibleDuplicate, TaxIdentifierMatch } from "@/lib/clients-api";

export type ClientsText = Dictionary["clients"];
export type ErrorsText = Dictionary["errors"];

/** Estado das Server Actions do cadastro de clientes. */
export type ClientFormState = {
  /** Resultado para o Conform (erros por campo, valores enviados). */
  result?: SubmissionResult<string[]>;
  /** Gravou: a tela mostra o snackbar e fecha a edição. */
  ok?: boolean;
  /** Erro geral (código da API): aparece no formulário e no snackbar. */
  error?: { code: string; details?: unknown };
  /** Novo cliente com número fiscal de pessoa já cadastrada (409 TAX_IDENTIFIER_MATCH). */
  match?: TaxIdentifierMatch;
  /** 409 CLIENT_ALREADY_EXISTS: a pessoa já é cliente (número e situação para o aviso). */
  existing?: ExistingClient;
  /** Novo cliente sem número fiscal, com o mesmo nome de outra pessoa. */
  duplicates?: PossibleDuplicate[];
  /** Quem já tem o número fiscal (409 TAX_IDENTIFIER_TAKEN), para a mensagem do campo. */
  takenBy?: string;
} | null;

export type ClientAction = (state: ClientFormState, formData: FormData) => Promise<ClientFormState>;

/**
 * Resultado das Server Actions chamadas direto do navegador, sem formulário (envio de
 * arquivos, links de leitura): o dado ou o erro da API (código traduzido na tela).
 */
export type CallResult<T> = { ok: true; data: T } | { ok: false; error: { code: string; details?: unknown } };

/**
 * Metadado de campo do Conform sem o tipo do schema: os grupos de campos servem tanto ao
 * formulário de cadastro (todas as seções) quanto à edição de uma seção da ficha.
 */
export type AnyField = FieldMetadata<unknown, Record<string, unknown>, string[]> & {
  getFieldList: () => AnyField[];
  getFieldset: () => AnyFields;
};
export type AnyFields = Record<string, AnyField>;

/** Valores iniciais de um formulário da ficha (texto, "on" de checkbox, listas). */
export type FormDefaults = Record<string, string | undefined | string[] | Record<string, string>[]>;

/** As ações de lista do formulário (Conform) que os grupos de campos usam. */
export type ListIntents = {
  insert(payload: { name: string; defaultValue?: unknown }): void;
  remove(payload: { name: string; index: number }): void;
};
