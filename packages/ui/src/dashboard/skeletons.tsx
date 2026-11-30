// Esqueletos no formato das telas: aparecem no lugar do conteúdo enquanto a API responde
// (fallback do <Suspense> e `loading.tsx`). Sem estado: servem a Server Components.

const bar = "rounded bg-line";

/** Lista: barra de busca, cabeçalho e linhas da tabela. */
export function TableSkeleton({
  label,
  rows = 8,
  columns = 5,
}: {
  label: string;
  rows?: number;
  columns?: number;
}) {
  return (
    <div
      role="status"
      aria-label={label}
      className="animate-pulse rounded-xl border border-line bg-white px-4 pt-4 pb-3 sm:px-5 sm:pt-5"
    >
      <div className="flex flex-col gap-2 pb-3 sm:flex-row sm:justify-between">
        <span className={`${bar} h-9 w-full sm:w-80`} />
        <span className="flex gap-2">
          <span className={`${bar} h-8 w-24`} />
          <span className={`${bar} h-8 w-24`} />
        </span>
      </div>
      <div className="h-9 rounded bg-[#f3f6f4]" />
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="flex items-center gap-4 border-b border-line-soft py-3.5">
          <span className="size-8 shrink-0 rounded-lg bg-line" />
          {Array.from({ length: columns - 1 }, (_, column) => (
            <span
              key={column}
              className={`${bar} h-3.5`}
              style={{ width: `${column === 0 ? 22 : 14 - ((row + column) % 3) * 2}%` }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Ficha: cabeçalho e cartões em duas colunas. `header={false}` quando o cabeçalho já está
 * na tela (ex.: abas da ficha, em que ele fica no layout); `columns={1}` para um cartão
 * na largura toda.
 */
export function SheetSkeleton({
  label,
  cards = 6,
  header = true,
  columns = 2,
}: {
  label: string;
  cards?: number;
  header?: boolean;
  columns?: 1 | 2;
}) {
  return (
    <div role="status" aria-label={label} className="animate-pulse space-y-5">
      {header ? (
        <div className="flex items-center gap-4">
          <span className="size-14 rounded-xl bg-line" />
          <span className="flex flex-1 flex-col gap-2">
            <span className={`${bar} h-6 w-1/3`} />
            <span className={`${bar} h-3.5 w-1/4`} />
          </span>
        </div>
      ) : null}
      <div className={`grid gap-4 ${columns === 2 ? "lg:grid-cols-2" : ""}`}>
        {Array.from({ length: cards }, (_, card) => (
          <div key={card} className="space-y-3 rounded-xl border border-line bg-white p-5">
            <span className={`${bar} block h-4 w-1/3`} />
            {Array.from({ length: 3 }, (_, line) => (
              <span
                key={line}
                className={`${bar} block h-3`}
                style={{ width: `${85 - line * 18}%` }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Formulário: seções com rótulos e campos. */
export function FormSkeleton({ label, sections = 3 }: { label: string; sections?: number }) {
  return (
    <div role="status" aria-label={label} className="animate-pulse space-y-4">
      {Array.from({ length: sections }, (_, section) => (
        <div key={section} className="space-y-4 rounded-xl border border-line bg-white p-5">
          <span className={`${bar} block h-4 w-1/4`} />
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 4 }, (_, field) => (
              <div key={field} className="space-y-2">
                <span className={`${bar} block h-3 w-1/3`} />
                <span className="block h-[38px] rounded-lg border border-line bg-[#f8faf8]" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
