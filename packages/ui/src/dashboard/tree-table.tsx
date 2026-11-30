"use client";

import { ChevronRight, ChevronsDownUp, ChevronsUpDown } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { buttonClass, tableClass } from "./styles";

/*
 * Tabela em árvore: cada linha pode abrir e mostrar as linhas filhas, em qualquer
 * profundidade (documento → arquivos; parceiro → associados → funcionários). Genérica:
 * quem usa diz as colunas, o id e os filhos de cada linha. Linhas de tipos diferentes
 * entram como uma união (ex.: `{ kind: "document" } | { kind: "file" }`), e cada coluna
 * decide o que mostrar para cada tipo.
 *
 * Acessibilidade: tabela comum; o botão de abrir/fechar fica na primeira coluna, com
 * `aria-expanded` e `aria-controls` apontando para as linhas filhas. O nível aparece pelo
 * recuo da primeira coluna.
 *
 * Celular: esconda colunas com `hideBelow` e deixe o texto das células quebrar
 * (`[overflow-wrap:anywhere]` em vez de `truncate`): numa tabela, texto que não quebra
 * alarga a coluna e empurra as outras para fora da tela.
 */

export type TreeRowInfo = {
  /** 0 nas linhas de cima. */
  depth: number;
  expanded: boolean;
  hasChildren: boolean;
};

export type TreeTableColumn<T> = {
  id: string;
  header: ReactNode;
  cell: (row: T, info: TreeRowInfo) => ReactNode;
  /** Classes do `th` e do `td` da coluna (largura, quebra de linha...). */
  className?: string;
  /** A coluna some abaixo desta largura de tela (a primeira coluna nunca some). */
  hideBelow?: "sm" | "md" | "lg";
  /** "end" para números e ações. */
  align?: "start" | "end";
  /** Cabeçalho só para leitores de tela (ex.: a coluna de ações). */
  srOnlyHeader?: boolean;
};

export type TreeTableLabels = {
  /** Usados como "Expandir: <nome da linha>". */
  expand: string;
  collapse: string;
  expandAll: string;
  collapseAll: string;
};

const HIDE = { sm: "max-sm:hidden", md: "max-md:hidden", lg: "max-lg:hidden" } as const;

export function TreeTable<T>({
  rows,
  columns,
  getRowId,
  getChildren,
  rowLabel,
  labels,
  defaultExpanded = false,
  caption,
}: {
  rows: readonly T[];
  columns: readonly TreeTableColumn<T>[];
  getRowId: (row: T) => string;
  /** Filhos da linha; vazio ou `undefined` = folha (sem botão de abrir). */
  getChildren?: (row: T) => readonly T[] | undefined;
  /** Nome da linha nos botões de abrir/fechar. */
  rowLabel: (row: T) => string;
  labels: TreeTableLabels;
  /** Como cada linha começa (aberta ou fechada); depois vale o que a pessoa escolher. */
  defaultExpanded?: boolean | ((row: T, depth: number) => boolean);
  /** Título da tabela para leitores de tela. */
  caption?: string;
}) {
  const prefix = useId();
  // Só guarda o que a pessoa mudou: linhas novas (depois de um envio, por exemplo) seguem o
  // padrão, e as que já existiam mantêm o estado entre as atualizações da lista.
  const [toggled, setToggled] = useState<ReadonlyMap<string, boolean>>(new Map());

  const childrenOf = (row: T) => getChildren?.(row) ?? [];
  const isExpanded = (row: T, depth: number) =>
    toggled.get(getRowId(row)) ??
    (typeof defaultExpanded === "function" ? defaultExpanded(row, depth) : defaultExpanded);

  // Linhas com filhos, em qualquer nível (para "expandir/recolher tudo").
  const parents: { row: T; depth: number }[] = [];
  const collect = (list: readonly T[], depth: number) => {
    for (const row of list) {
      const children = childrenOf(row);
      if (children.length > 0) {
        parents.push({ row, depth });
        collect(children, depth + 1);
      }
    }
  };
  collect(rows, 0);
  const allExpanded = parents.length > 0 && parents.every(({ row, depth }) => isExpanded(row, depth));

  const setAll = (value: boolean) =>
    setToggled(new Map(parents.map(({ row }) => [getRowId(row), value])));
  const toggle = (id: string, value: boolean) =>
    setToggled((current) => new Map(current).set(id, value));

  const rowDomId = (row: T) => `${prefix}-row-${getRowId(row)}`;
  const cellClass = (column: TreeTableColumn<T>, first: boolean) =>
    [
      column.className,
      !first && column.hideBelow ? HIDE[column.hideBelow] : "",
      column.align === "end" ? "text-right" : "",
    ]
      .filter(Boolean)
      .join(" ");

  const renderRows = (list: readonly T[], depth: number): ReactNode[] =>
    list.flatMap((row) => {
      const id = getRowId(row);
      const children = childrenOf(row);
      const hasChildren = children.length > 0;
      const expanded = hasChildren && isExpanded(row, depth);
      const info: TreeRowInfo = { depth, expanded, hasChildren };
      const name = rowLabel(row);
      const line = (
        <tr
          key={id}
          id={rowDomId(row)}
          data-depth={depth}
          className={`${tableClass.row} ${depth > 0 ? "bg-[#fafcfb]" : ""}`}
        >
          {columns.map((column, index) =>
            index === 0 ? (
              <td key={column.id} className={`${tableClass.td} ${cellClass(column, true)}`}>
                {/* Recuo por nível: menor no celular, para sobrar espaço ao texto. */}
                <div
                  className="flex min-w-0 items-center gap-1.5 [--tree-indent:1rem] sm:[--tree-indent:1.5rem]"
                  style={{ paddingInlineStart: `calc(var(--tree-indent) * ${depth})` }}
                >
                  {hasChildren ? (
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={expanded ? children.map(rowDomId).join(" ") : undefined}
                      aria-label={`${expanded ? labels.collapse : labels.expand}: ${name}`}
                      title={expanded ? labels.collapse : labels.expand}
                      onClick={() => toggle(id, !expanded)}
                      className="grid size-6 shrink-0 place-items-center rounded-md text-ink-faint transition hover:bg-[#eef3ef] hover:text-brand-700 focus-visible:ring-3 focus-visible:ring-brand-600/20 focus-visible:outline-none"
                    >
                      <ChevronRight aria-hidden className={`size-4 transition-transform ${expanded ? "rotate-90" : ""}`} />
                    </button>
                  ) : (
                    // Folha: o espaço do botão mantém o texto alinhado com as irmãs.
                    <span aria-hidden className="size-6 shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">{column.cell(row, info)}</div>
                </div>
              </td>
            ) : (
              <td key={column.id} className={`${tableClass.td} ${cellClass(column, false)}`}>
                {column.cell(row, info)}
              </td>
            ),
          )}
        </tr>
      );
      return expanded ? [line, ...renderRows(children, depth + 1)] : [line];
    });

  return (
    <div className={tableClass.wrapper}>
      <table className={tableClass.table}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead className={tableClass.head}>
          <tr>
            {columns.map((column, index) => (
              <th key={column.id} scope="col" className={`${tableClass.th} ${cellClass(column, index === 0)}`}>
                {index === 0 ? (
                  <span className="flex items-center gap-1.5">
                    {parents.length > 0 ? (
                      <button
                        type="button"
                        aria-label={allExpanded ? labels.collapseAll : labels.expandAll}
                        title={allExpanded ? labels.collapseAll : labels.expandAll}
                        onClick={() => setAll(!allExpanded)}
                        className={`${buttonClass("ghost", "icon")} -my-1 size-6 text-ink-faint`}
                      >
                        {allExpanded ? <ChevronsDownUp aria-hidden /> : <ChevronsUpDown aria-hidden />}
                      </button>
                    ) : (
                      <span aria-hidden className="size-6 shrink-0" />
                    )}
                    {column.header}
                  </span>
                ) : column.srOnlyHeader ? (
                  <span className="sr-only">{column.header}</span>
                ) : (
                  column.header
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{renderRows(rows, 0)}</tbody>
      </table>
    </div>
  );
}
