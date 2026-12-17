// Copyright (c) 2026 VTuberDex. Todos los derechos reservados. Ver LICENSE.
"use client";
/** Paginación simple con ventana de páginas. */
import { useI18n } from "@/lib/i18n";

export interface PaginationProps {
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
}

function windowedPages(page: number, pageCount: number, span = 2): number[] {
  const start = Math.max(1, Math.min(page - span, pageCount - span * 2));
  const end = Math.min(pageCount, Math.max(page + span, span * 2 + 1));
  const pages: number[] = [];
  for (let value = start; value <= end; value += 1) {
    pages.push(value);
  }
  return pages;
}

export function Pagination({
  page,
  pageCount,
  onPage,
}: Readonly<PaginationProps>) {
  const { t } = useI18n();
  if (pageCount <= 1) {
    return null;
  }
  const pages = windowedPages(page, pageCount);
  // La ventana nunca está vacía con más de una página; el respaldo solo calma al tipo.
  const ultima = pages.at(-1) ?? pageCount;

  const buttonClass = (active: boolean) =>
    `min-w-9 rounded-lg border px-3 py-1.5 font-mono text-xs transition-colors ${
      active
        ? "border-dex-accent bg-dex-accent/15 text-dex-accent"
        : "border-dex-line text-dex-muted hover:border-dex-accent/50 hover:text-dex-ink"
    }`;

  return (
    <nav
      className="dex-paginas mt-4 flex flex-wrap items-center justify-center gap-2"
      aria-label={t("paginacion.etiqueta")}
    >
      <button
        type="button"
        onClick={() => onPage(page - 1)}
        disabled={page <= 1}
        className={buttonClass(false)}
      >
        {t("paginacion.anterior")}
      </button>
      <div className="dex-numeros contents">
        {pages[0] > 1 && (
          <>
            <button
              type="button"
              onClick={() => onPage(1)}
              className={buttonClass(page === 1)}
            >
              1
            </button>
            {pages[0] > 2 && <span className="text-dex-muted">…</span>}
          </>
        )}
        {pages.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => onPage(value)}
            aria-current={value === page ? "page" : undefined}
            className={buttonClass(value === page)}
          >
            {value}
          </button>
        ))}
        {ultima < pageCount && (
          <>
            {ultima < pageCount - 1 && <span className="text-dex-muted">…</span>}
            <button
              type="button"
              onClick={() => onPage(pageCount)}
              className={buttonClass(page === pageCount)}
            >
              {pageCount}
            </button>
          </>
        )}
      </div>
      <button
        type="button"
        onClick={() => onPage(page + 1)}
        disabled={page >= pageCount}
        className={buttonClass(false)}
      >
        {t("paginacion.siguiente")}
      </button>
    </nav>
  );
}

export default Pagination;
