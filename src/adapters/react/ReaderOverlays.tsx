import { Search, X } from "lucide-react";
import { type JSX, useEffect, useMemo, useState } from "react";
import type { Article, ComposedSheet } from "../../domain/types";
import newsprintTileUrl from "../../site/art/newsprint-grain-tile.avif";

export interface SheetListDrawerProps {
  readonly open: boolean;
  readonly publicationTitle: string;
  readonly sheets: readonly ComposedSheet[];
  readonly activeSpreadIndex: number;
  readonly onJumpToSpread: (spreadIndex: number, sheetIndex?: number) => void;
  readonly onSelectArticle: (slug: string, sheetIndex?: number) => void;
  readonly onClose: () => void;
}

/**
 * 紙面一覧ドロワー（各面の見出しと面番号を新聞索引風に一覧表示し、即ジャンプ）。
 */
export function SheetListDrawer({
  open,
  publicationTitle,
  sheets,
  activeSpreadIndex,
  onJumpToSpread,
  onSelectArticle,
  onClose,
}: SheetListDrawerProps): JSX.Element | null {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      aria-label="紙面一覧"
      aria-modal="true"
      className="baiten-drawer-backdrop"
      dir="ltr"
      onClick={onClose}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      role="dialog"
    >
      <div
        className="baiten-bn-drawer"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        role="document"
        style={{ backgroundImage: `url(${newsprintTileUrl})` }}
      >
        <div className="baiten-bn-drawer__handle" aria-hidden="true" />
        <div className="baiten-bn-drawer__inner">
          <header className="baiten-bn-drawer__header">
            <div>
              <h2 className="baiten-bn-drawer__title">紙面一覧</h2>
              <p className="baiten-bn-drawer__pub">
                {publicationTitle}・全 {sheets.length} 面
              </p>
            </div>
            <button
              aria-label="紙面一覧を閉じる"
              className="baiten-bn-drawer__close"
              onClick={onClose}
              type="button"
            >
              <X aria-hidden="true" size={20} />
            </button>
          </header>

          <ul className="baiten-sheetlist">
            {sheets.map((sheet, sheetIdx) => {
              const targetSpread = Math.floor((sheet.page - 1) / 2);
              const isCurrent = targetSpread === activeSpreadIndex;
              return (
                <li
                  className={`baiten-sheetlist__card${isCurrent ? " is-active" : ""}`}
                  key={sheet.page}
                >
                  <button
                    className="baiten-sheetlist__jump"
                    onClick={() => {
                      onJumpToSpread(targetSpread, sheetIdx);
                      onClose();
                    }}
                    type="button"
                  >
                    <span className="baiten-sheetlist__folio">
                      {sheet.page === 1 ? "一面" : `${sheet.page}面`}
                    </span>
                    <span className="baiten-sheetlist__count">
                      {sheet.blocks.length}記事
                    </span>
                  </button>
                  <ul className="baiten-sheetlist__articles">
                    {sheet.blocks.map((block) => (
                      <li key={block.article.slug}>
                        <button
                          className="baiten-sheetlist__article-btn"
                          onClick={() => {
                            onClose();
                            onSelectArticle(block.article.slug, sheetIdx);
                          }}
                          type="button"
                        >
                          {block.article.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  );
}

export interface PaperSearchDialogProps {
  readonly open: boolean;
  readonly publicationTitle: string;
  readonly articles: readonly Article[];
  readonly onSelectArticle: (slug: string) => void;
  readonly onClose: () => void;
}

/**
 * 紙面内検索ダイアログ（見出し・本文要約・タグから即時絞り込み）。
 */
export function PaperSearchDialog({
  open,
  publicationTitle,
  articles,
  onSelectArticle,
  onClose,
}: PaperSearchDialogProps): JSX.Element | null {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return articles.slice(0, 8);
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        (a.subtitle ?? "").toLowerCase().includes(q) ||
        (a.tags ?? []).some((t) => t.toLowerCase().includes(q))
    );
  }, [articles, query]);

  if (!open) return null;

  return (
    <div
      aria-label="紙面内検索"
      aria-modal="true"
      className="baiten-drawer-backdrop baiten-drawer-backdrop--center"
      dir="ltr"
      onClick={onClose}
      onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}
      role="dialog"
    >
      <div
        className="baiten-search-modal"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.stopPropagation()}
        role="document"
        style={{ backgroundImage: `url(${newsprintTileUrl})` }}
      >
        <div className="baiten-search-modal__inner">
          <header className="baiten-bn-drawer__header">
            <h2 className="baiten-bn-drawer__title">
              {publicationTitle}を検索
            </h2>
            <button
              aria-label="検索を閉じる"
              className="baiten-bn-drawer__close"
              onClick={onClose}
              type="button"
            >
              <X aria-hidden="true" size={20} />
            </button>
          </header>

          <label className="baiten-archive-search">
            <Search aria-hidden="true" size={16} />
            <input
              onChange={(event) => setQuery(event.target.value)}
              placeholder="見出し・キーワードを入力"
              type="search"
              value={query}
            />
          </label>

          <ul className="baiten-search-modal__list">
            {results.length === 0 ? (
              <li className="baiten-archive-empty">
                一致する記事はありません。
              </li>
            ) : (
              results.map((article) => (
                <li key={article.slug}>
                  <button
                    className="baiten-search-modal__item"
                    onClick={() => {
                      onClose();
                      onSelectArticle(article.slug);
                    }}
                    type="button"
                  >
                    <strong>{article.title}</strong>
                    <span>{article.summary}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
