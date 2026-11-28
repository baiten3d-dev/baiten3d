import { ChevronLeft, Search, Store } from "lucide-react";
import { type JSX, useMemo, useState } from "react";
import type {
  Article,
  ComposedEdition,
  ComposedPublication,
  EditionKind,
} from "../../domain/types";
import mobileSheetPlateUrl from "../../site/art/mobile-sheet-blank.webp";
import newsprintTileUrl from "../../site/art/newsprint-grain-tile.webp";
import { READING_SCENES } from "./scenes";

export interface ArchiveIndexViewProps {
  readonly publication: ComposedPublication;
  readonly assetBase?: string;
  readonly pageSize?: number;
  readonly onBackToLatest?: () => void;
  readonly onBackToStand?: () => void;
  readonly onSelectArticle?: (articleSlug: string) => void;
}

type KindFilter = "all" | EditionKind;

interface IndexedArticleRow {
  readonly article: Article;
  readonly edition: ComposedEdition | null;
  readonly yearMonth: string;
}

/**
 * 全記事アーカイブ・記事索引シート（/<pub>/archive/）。
 *
 * 500 記事規模でも高速に絞り込める縮刷版索引シートを、
 * 実写古紙テクスチャ（PC）および四つ折り新聞束（スマホ）上に描画する。
 * 人気順・PV 数値は持たず、新着順・号種別・年月・キーワードで一貫して検索できる。
 */
export function ArchiveIndexView({
  publication,
  assetBase = "./",
  pageSize = 12,
  onBackToLatest,
  onBackToStand,
  onSelectArticle,
}: ArchiveIndexViewProps): JSX.Element {
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [monthFilter, setMonthFilter] = useState<string>("all");
  const [pageIndex, setPageIndex] = useState(1);

  const scenePreset = READING_SCENES[publication.config.scene];

  const allRows = useMemo<IndexedArticleRow[]>(() => {
    return publication.allArticles
      .map((article) => {
        const edition =
          publication.editions.find((e) =>
            e.sheets.some((s) =>
              s.blocks.some((b) => b.article.slug === article.slug)
            )
          ) ?? publication.latestEdition;
        return {
          article,
          edition,
          yearMonth: article.publishedAt.slice(0, 7),
        };
      })
      .sort((a, b) =>
        b.article.publishedAt.localeCompare(a.article.publishedAt)
      );
  }, [publication]);

  const months = useMemo(() => {
    const set = new Set<string>();
    for (const row of allRows) {
      if (row.yearMonth) set.add(row.yearMonth);
    }
    return [...set].sort((a, b) => b.localeCompare(a));
  }, [allRows]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRows.filter((row) => {
      if (kindFilter !== "all" && row.edition?.kind !== kindFilter) {
        return false;
      }
      if (monthFilter !== "all" && row.yearMonth !== monthFilter) {
        return false;
      }
      if (!q) return true;
      return (
        row.article.title.toLowerCase().includes(q) ||
        row.article.summary.toLowerCase().includes(q) ||
        (row.article.subtitle ?? "").toLowerCase().includes(q) ||
        (row.article.tags ?? []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [allRows, kindFilter, monthFilter, query]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(pageIndex, totalPages);
  const pageRows = filteredRows.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  // 年月ごとにグループ化
  const grouped = useMemo(() => {
    const map = new Map<string, IndexedArticleRow[]>();
    for (const row of pageRows) {
      const list = map.get(row.yearMonth) ?? [];
      list.push(row);
      map.set(row.yearMonth, list);
    }
    return [...map.entries()];
  }, [pageRows]);

  const handleOpenArticle = (slug: string) => {
    if (onSelectArticle) {
      onSelectArticle(slug);
      return;
    }
    window.location.href = `${assetBase}${publication.config.id}/${slug}/`;
  };

  return (
    <section
      aria-label={`${publication.config.title} 全記事アーカイブ`}
      className="baiten-archive-scene"
      dir="ltr"
      style={{
        backgroundColor: scenePreset.fallbackColor,
        backgroundImage: `url(${scenePreset.backgroundUrl})`,
      }}
    >
      <div
        aria-hidden="true"
        className="baiten-viewer__scrim"
        style={{ background: scenePreset.scrimGradient }}
      />

      <header className="baiten-archive-topbar">
        <button
          className="baiten-glass-btn"
          onClick={() => {
            if (onBackToLatest) {
              onBackToLatest();
            } else {
              window.location.href = `${assetBase}${publication.config.id}/`;
            }
          }}
          type="button"
        >
          <ChevronLeft aria-hidden="true" size={16} />
          <span>最新号へ戻る</span>
        </button>

        <button
          className="baiten-glass-btn"
          onClick={() => {
            if (onBackToStand) {
              onBackToStand();
            } else {
              window.location.href = assetBase;
            }
          }}
          type="button"
        >
          <Store aria-hidden="true" size={16} />
          <span>駅売店へ</span>
        </button>
      </header>

      <main className="baiten-archive-stage">
        <div
          className="baiten-archive-sheet"
          style={{ backgroundImage: `url(${newsprintTileUrl})` }}
        >
          <img
            alt=""
            aria-hidden="true"
            className="baiten-archive-sheet__mobile-plate"
            src={mobileSheetPlateUrl}
          />
          <div className="baiten-archive-sheet__inner">
            <header className="baiten-archive-masthead">
              <h1>記事索引・全記事アーカイブ</h1>
              <span className="baiten-archive-masthead__count">
                {publication.config.title}・全 {publication.allArticles.length}{" "}
                記事
              </span>
            </header>

            <div className="baiten-archive-controls">
              <label
                aria-label="キーワードで記事を検索"
                className="baiten-archive-search"
              >
                <Search aria-hidden="true" size={15} />
                <input
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPageIndex(1);
                  }}
                  placeholder="キーワードで記事を検索"
                  type="search"
                  value={query}
                />
              </label>

              <div
                aria-label="号種別フィルタ"
                className="baiten-archive-kinds"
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
                    aria-selected={kindFilter === key}
                    className={`baiten-archive-kind-btn${kindFilter === key ? " is-active" : ""}`}
                    key={key}
                    onClick={() => {
                      setKindFilter(key);
                      setPageIndex(1);
                    }}
                    role="tab"
                    type="button"
                  >
                    {label}
                  </button>
                ))}
              </div>

              <label className="baiten-archive-month">
                <span className="baiten-sr-only">期間を絞る</span>
                <select
                  onChange={(event) => {
                    setMonthFilter(event.target.value);
                    setPageIndex(1);
                  }}
                  value={monthFilter}
                >
                  <option value="all">すべての期間</option>
                  {months.map((m) => (
                    <option key={m} value={m}>
                      {formatYearMonth(m)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {grouped.length === 0 ? (
              <p className="baiten-archive-empty">
                条件に一致する記事は見つかりませんでした。
              </p>
            ) : (
              <div className="baiten-archive-groups">
                {grouped.map(([ym, rows]) => (
                  <section className="baiten-archive-group" key={ym}>
                    <h2 className="baiten-archive-group__heading">
                      {formatYearMonth(ym)}
                    </h2>
                    <ul className="baiten-archive-rows">
                      {rows.map(({ article, edition }) => {
                        const badgeClass =
                          edition?.kind === "extra"
                            ? "baiten-bn-badge--extra"
                            : edition?.kind === "special"
                              ? "baiten-bn-badge--special"
                              : "baiten-bn-badge--regular";
                        return (
                          <li className="baiten-archive-row" key={article.slug}>
                            <button
                              className="baiten-archive-row__btn"
                              onClick={() => handleOpenArticle(article.slug)}
                              type="button"
                            >
                              <time className="baiten-archive-row__date">
                                {formatMonthDay(article.publishedAt)}
                              </time>
                              <span className={`baiten-bn-badge ${badgeClass}`}>
                                {edition?.label.replace(/^最新・/, "") ??
                                  "通常号"}
                              </span>
                              <span className="baiten-archive-row__title">
                                {article.title}
                                {article.subtitle
                                  ? ` — ${article.subtitle}`
                                  : ""}
                              </span>
                              <span
                                aria-hidden="true"
                                className="baiten-archive-row__arrow"
                              >
                                →
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            )}

            <nav aria-label="ページ送り" className="baiten-archive-pagination">
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                <button
                  aria-current={p === safePage ? "page" : undefined}
                  className={`baiten-page-num${p === safePage ? " is-active" : ""}`}
                  key={p}
                  onClick={() => setPageIndex(p)}
                  type="button"
                >
                  {p}
                </button>
              ))}
              {safePage < totalPages ? (
                <button
                  className="baiten-page-next"
                  onClick={() =>
                    setPageIndex((p) => Math.min(totalPages, p + 1))
                  }
                  type="button"
                >
                  次へ →
                </button>
              ) : null}
            </nav>
          </div>
        </div>
      </main>
    </section>
  );
}

function formatYearMonth(ym: string): string {
  const parts = ym.split("-");
  if (parts.length !== 2) return ym;
  return `${parts[0]}年${Number(parts[1])}月`;
}

function formatMonthDay(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${Number(parts[1])}月${Number(parts[2])}日`;
}
