import { X } from "lucide-react";
import { type JSX, useEffect, useMemo, useState } from "react";
import type { ComposedEdition, EditionKind } from "../../domain/types";
import newsprintTileUrl from "../../site/art/newsprint-grain-tile.webp";
import spreadPlateUrl from "../../site/art/spread-newsprint-blank.webp";

export interface BackNumberDrawerProps {
  readonly open: boolean;
  readonly publicationTitle: string;
  readonly editions: readonly ComposedEdition[];
  readonly activeEditionId?: string;
  readonly onSelectEdition: (editionId: string) => void;
  readonly onOpenArchive: () => void;
  readonly onClose: () => void;
}

type KindFilter = "all" | EditionKind;

/**
 * バックナンバー・号切替パネル（PC右ドロワー / スマホボトムシート）。
 *
 * 実写古紙テクスチャ＋新聞二重罫線カード調で、`すべて / 通常号 / 特集号 / 号外`
 * を機械的に切り替えられ、人気順やPV数値は一切持たない。
 */
export function BackNumberDrawer({
  open,
  publicationTitle,
  editions,
  activeEditionId,
  onSelectEdition,
  onOpenArchive,
  onClose,
}: BackNumberDrawerProps): JSX.Element | null {
  const [filter, setFilter] = useState<KindFilter>("all");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    if (filter === "all") return editions;
    return editions.filter((e) => e.kind === filter);
  }, [editions, filter]);

  if (!open) return null;

  return (
    <div
      aria-label="バックナンバー"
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
              <h2 className="baiten-bn-drawer__title">バックナンバー</h2>
              <p className="baiten-bn-drawer__pub">{publicationTitle}</p>
            </div>
            <button
              aria-label="バックナンバーを閉じる"
              className="baiten-bn-drawer__close"
              onClick={onClose}
              type="button"
            >
              <X aria-hidden="true" size={20} />
            </button>
          </header>

          <div
            aria-label="号種別フィルタ"
            className="baiten-bn-tabs"
            role="tablist"
          >
            {(
              [
                ["all", "すべて"],
                ["regular", "通常号"],
                ["special", "特集号"],
                ["extra", "号外"],
              ] as const
            ).map(([key, label]) => (
              <button
                aria-selected={filter === key}
                className={`baiten-bn-tabs__btn${filter === key ? " is-active" : ""}`}
                key={key}
                onClick={() => setFilter(key)}
                role="tab"
                type="button"
              >
                {label}
              </button>
            ))}
          </div>

          <ul className="baiten-bn-list">
            {filtered.map((edition, index) => {
              const isActive = edition.id === activeEditionId;
              const isLatest = index === 0 && edition.kind === "regular";
              const badgeClass =
                edition.kind === "extra"
                  ? "baiten-bn-badge--extra"
                  : edition.kind === "special"
                    ? "baiten-bn-badge--special"
                    : isLatest
                      ? "baiten-bn-badge--latest"
                      : "baiten-bn-badge--regular";
              return (
                <li
                  className={`baiten-bn-item${isActive ? " is-active" : ""}`}
                  key={edition.id}
                >
                  <button
                    className="baiten-bn-item__btn"
                    onClick={() => {
                      onSelectEdition(edition.id);
                      onClose();
                    }}
                    type="button"
                  >
                    <div className="baiten-bn-thumb" aria-hidden="true">
                      <img
                        alt=""
                        className="baiten-bn-thumb__img"
                        src={spreadPlateUrl}
                      />
                      <span className="baiten-bn-thumb__lines" />
                      {edition.kind === "extra" ? (
                        <span className="baiten-bn-thumb__stamp">号外</span>
                      ) : null}
                      {edition.kind === "special" ? (
                        <span className="baiten-bn-thumb__ribbon">特集</span>
                      ) : null}
                    </div>
                    <div className="baiten-bn-item__meta">
                      <div className="baiten-bn-item__top">
                        <span className={`baiten-bn-badge ${badgeClass}`}>
                          {edition.label}
                        </span>
                        <time className="baiten-bn-item__date">
                          {formatJapaneseDate(edition.publishedAt)}
                        </time>
                      </div>
                      <p className="baiten-bn-item__headline">
                        {edition.leadArticle?.title ?? edition.label}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>

          <footer className="baiten-bn-drawer__footer">
            <button
              className="baiten-bn-drawer__archive-link"
              onClick={() => {
                onClose();
                onOpenArchive();
              }}
              type="button"
            >
              <span>全記事アーカイブを見る</span>
              <span aria-hidden="true">→</span>
            </button>
          </footer>
        </div>
      </div>
    </div>
  );
}

function formatJapaneseDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`;
}
