import { Newspaper, Search, X } from "lucide-react";
import { type JSX, useMemo, useState } from "react";
import type { ComposedPublication, ComposedSite } from "../../domain/types";
import kioskBgUrl from "../../site/art/kiosk-bg.webp";
import kioskWireUrl from "../../site/art/kiosk-wire-slot.webp";

export interface NewsstandViewProps {
  readonly site: ComposedSite;
  readonly assetBase?: string;
  readonly onSelectPublication?: (publicationId: string) => void;
  readonly onSelectArticle?: (
    publicationId: string,
    articleSlug: string
  ) => void;
}

type StandDisplayMode = "stand" | "list";

/**
 * 駅の売店（ニューススタンド）3D 陳列ラックビュー。
 *
 * カテゴリごとの新聞社が二つ折りで金属ワイヤーポケットに並び、
 * ホバー／フォーカスで引き出され、検索と「売店 / 一覧」切替にも対応する。
 */
export function NewsstandView({
  site,
  assetBase = "./",
  onSelectPublication,
  onSelectArticle,
}: NewsstandViewProps): JSX.Element {
  const [mode, setMode] = useState<StandDisplayMode>("stand");
  const [query, setQuery] = useState("");

  const normalizedQuery = query.trim().toLowerCase();

  const matchingPublications = useMemo(() => {
    if (!normalizedQuery) return site.publications;
    return site.publications.filter((pub) => {
      if (
        pub.config.title.toLowerCase().includes(normalizedQuery) ||
        pub.config.category.toLowerCase().includes(normalizedQuery)
      ) {
        return true;
      }
      return pub.allArticles.some(
        (article) =>
          article.title.toLowerCase().includes(normalizedQuery) ||
          article.summary.toLowerCase().includes(normalizedQuery) ||
          (article.tags ?? []).some((tag) =>
            tag.toLowerCase().includes(normalizedQuery)
          )
      );
    });
  }, [site.publications, normalizedQuery]);

  const matchingArticles = useMemo(() => {
    const items = site.publications.flatMap((pub) =>
      pub.allArticles.map((article) => ({
        publication: pub,
        article,
        edition:
          pub.editions.find((e) =>
            e.sheets.some((s) =>
              s.blocks.some((b) => b.article.slug === article.slug)
            )
          ) ?? pub.latestEdition,
      }))
    );
    const filtered = normalizedQuery
      ? items.filter(
          ({ publication, article }) =>
            article.title.toLowerCase().includes(normalizedQuery) ||
            article.summary.toLowerCase().includes(normalizedQuery) ||
            publication.config.title.toLowerCase().includes(normalizedQuery) ||
            publication.config.category.toLowerCase().includes(normalizedQuery)
        )
      : items;
    return filtered.sort((a, b) =>
      b.article.publishedAt.localeCompare(a.article.publishedAt)
    );
  }, [site.publications, normalizedQuery]);

  const handleOpenPublication = (publicationId: string) => {
    if (onSelectPublication) {
      onSelectPublication(publicationId);
      return;
    }
    window.location.href = `${assetBase}${publicationId}/`;
  };

  const handleOpenArticle = (publicationId: string, articleSlug: string) => {
    if (onSelectArticle) {
      onSelectArticle(publicationId, articleSlug);
      return;
    }
    window.location.href = `${assetBase}${publicationId}/${articleSlug}/`;
  };

  return (
    <div
      className="baiten-kiosk"
      style={{ backgroundImage: `url(${kioskBgUrl})` }}
    >
      <div className="baiten-kiosk__scrim" aria-hidden="true" />

      <header className="baiten-kiosk__topbar">
        <div className="baiten-pill baiten-pill--brand">
          <Newspaper aria-hidden="true" size={18} strokeWidth={1.7} />
          <span>駅売店</span>
        </div>
      </header>

      <div className="baiten-kiosk__hero">
        <h1 className="baiten-kiosk__title">{site.title}</h1>

        <div className="baiten-kiosk__controls">
          <label className="baiten-search" aria-label="記事・新聞社を検索">
            <Search
              aria-hidden="true"
              className="baiten-search__icon"
              size={16}
            />
            <input
              className="baiten-search__input"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="記事・新聞社を検索"
              type="search"
              value={query}
            />
            {query ? (
              <button
                aria-label="検索をクリア"
                className="baiten-search__clear"
                onClick={() => setQuery("")}
                type="button"
              >
                <X aria-hidden="true" size={14} />
              </button>
            ) : null}
          </label>

          <div
            aria-label="表示切替"
            className="baiten-segmented"
            role="tablist"
          >
            <button
              aria-selected={mode === "stand"}
              className={`baiten-segmented__btn${mode === "stand" ? " is-active" : ""}`}
              onClick={() => setMode("stand")}
              role="tab"
              type="button"
            >
              売店
            </button>
            <button
              aria-selected={mode === "list"}
              className={`baiten-segmented__btn${mode === "list" ? " is-active" : ""}`}
              onClick={() => setMode("list")}
              role="tab"
              type="button"
            >
              一覧
            </button>
          </div>
        </div>

        {normalizedQuery && mode === "stand" ? (
          <p className="baiten-kiosk__status" aria-live="polite">
            {matchingPublications.length}紙・{matchingArticles.length}
            件の記事が見つかりました
          </p>
        ) : null}
      </div>

      {mode === "stand" ? (
        <main className="baiten-rack-stage" aria-label="駅売店の新聞ラック">
          {matchingPublications.length === 0 ? (
            <div className="baiten-empty-card">
              <p>「{query}」に一致する新聞・記事は見つかりませんでした。</p>
            </div>
          ) : (
            <div className="baiten-rack">
              <div className="baiten-rack__frame">
                <div className="baiten-rack__grid">
                  {matchingPublications.map((pub, idx) => (
                    <FoldedNewspaperSlot
                      assetBase={assetBase}
                      defaultHighlighted={idx === 0 && !normalizedQuery}
                      key={pub.config.id}
                      onOpen={() => handleOpenPublication(pub.config.id)}
                      publication={pub}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
        </main>
      ) : (
        <main className="baiten-list-stage" aria-label="全新聞社・記事一覧">
          <div className="baiten-index-sheet">
            <div className="baiten-index-sheet__head">
              <h2>全新聞社・記事一覧</h2>
              <span>全 {matchingArticles.length} 記事</span>
            </div>
            {matchingArticles.length === 0 ? (
              <p className="baiten-index-sheet__empty">
                該当する記事はありません。
              </p>
            ) : (
              <ul className="baiten-index-list">
                {matchingArticles.map(({ publication, article, edition }) => (
                  <li
                    className="baiten-index-list__row"
                    key={`${publication.config.id}-${article.slug}`}
                  >
                    <button
                      className="baiten-index-list__btn"
                      onClick={() =>
                        handleOpenArticle(publication.config.id, article.slug)
                      }
                      type="button"
                    >
                      <time className="baiten-index-list__date">
                        {formatShortDate(article.publishedAt)}
                      </time>
                      <span
                        className={`baiten-badge baiten-badge--${publication.config.theme}`}
                      >
                        {publication.config.title}
                      </span>
                      {edition && edition.kind !== "regular" ? (
                        <span
                          className={`baiten-badge baiten-badge--${edition.kind}`}
                        >
                          {edition.label}
                        </span>
                      ) : null}
                      <span className="baiten-index-list__title">
                        {article.title}
                      </span>
                      <span
                        aria-hidden="true"
                        className="baiten-index-list__arrow"
                      >
                        →
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </main>
      )}
    </div>
  );
}

interface FoldedNewspaperSlotProps {
  readonly publication: ComposedPublication;
  readonly assetBase: string;
  readonly defaultHighlighted: boolean;
  readonly onOpen: () => void;
}

function FoldedNewspaperSlot({
  publication,
  assetBase,
  defaultHighlighted,
  onOpen,
}: FoldedNewspaperSlotProps): JSX.Element {
  const { config, latestEdition } = publication;
  const lead = latestEdition?.leadArticle ?? publication.allArticles[0];
  const secondary = publication.allArticles[1];
  const heroSrc = lead?.heroImage
    ? `${assetBase}${config.id}/${lead.heroImage}`
    : undefined;
  const hasExtra = publication.editions.some((e) => e.kind === "extra");

  return (
    <div className="baiten-slot">
      <div className="baiten-slot__pocket">
        <button
          aria-label={`${config.title}（${config.category}）を開く`}
          className={`baiten-folded baiten-folded--${config.theme}${defaultHighlighted ? " is-featured" : ""}`}
          onClick={onOpen}
          type="button"
        >
          <span className="baiten-folded__stack" aria-hidden="true" />
          <div className="baiten-folded__sheet">
            {config.theme === "sports" ? (
              <SportsFoldedFront
                heroSrc={heroSrc}
                leadTitle={lead?.title ?? config.title}
                secondaryTitle={secondary?.title}
                title={config.title}
              />
            ) : (
              <BroadsheetFoldedFront
                heroSrc={heroSrc}
                leadSummary={lead?.summary ?? ""}
                leadTitle={lead?.title ?? config.title}
                secondaryTitle={secondary?.title}
                showChart={config.theme === "economic"}
                theme={config.theme}
                title={config.title}
              />
            )}
            {hasExtra ? (
              <span className="baiten-folded__extra-tag">号外あり</span>
            ) : null}
          </div>
        </button>

        <img
          alt=""
          aria-hidden="true"
          className="baiten-slot__wire"
          decoding="async"
          src={kioskWireUrl}
        />
      </div>

      <div className="baiten-slot__ledge">
        <span className="baiten-plate">
          <span className="baiten-plate__rivet" aria-hidden="true" />
          <span className="baiten-plate__label">{config.category}</span>
          <span className="baiten-plate__rivet" aria-hidden="true" />
        </span>
      </div>
    </div>
  );
}

function BroadsheetFoldedFront({
  title,
  theme,
  leadTitle,
  secondaryTitle,
  leadSummary,
  heroSrc,
  showChart,
}: {
  title: string;
  theme: string;
  leadTitle: string;
  secondaryTitle?: string;
  leadSummary: string;
  heroSrc?: string;
  showChart: boolean;
}): JSX.Element {
  return (
    <div className="baiten-mini-paper">
      <div className="baiten-mini-paper__meta">
        <span>{title}</span>
        <span>第142号</span>
      </div>
      <div className="baiten-mini-paper__top">
        <div className={`baiten-mini-masthead baiten-mini-masthead--${theme}`}>
          {title}
        </div>
        <div className="baiten-mini-paper__main">
          <div className="baiten-mini-headline-h">{leadTitle}</div>
          <div className="baiten-mini-paper__body-grid">
            {secondaryTitle ? (
              <div className="baiten-mini-subhead-v">{secondaryTitle}</div>
            ) : null}
            <div className="baiten-mini-visual-col">
              {showChart ? (
                <svg
                  aria-hidden="true"
                  className="baiten-mini-chart"
                  viewBox="0 0 180 95"
                >
                  <line
                    x1="12"
                    y1="82"
                    x2="170"
                    y2="82"
                    stroke="#444"
                    strokeWidth="1"
                  />
                  <line
                    x1="12"
                    y1="12"
                    x2="12"
                    y2="82"
                    stroke="#444"
                    strokeWidth="1"
                  />
                  <line
                    x1="12"
                    y1="48"
                    x2="170"
                    y2="48"
                    stroke="#c8c0ae"
                    strokeDasharray="2 2"
                    strokeWidth="0.8"
                  />
                  <polyline
                    fill="none"
                    points="18,72 48,60 78,64 108,42 138,34 166,18"
                    stroke="#2E5640"
                    strokeWidth="2.2"
                  />
                  <polyline
                    fill="none"
                    points="18,78 48,70 78,69 108,58 138,50 166,38"
                    stroke="#555"
                    strokeWidth="1.4"
                  />
                </svg>
              ) : heroSrc ? (
                <img
                  alt=""
                  className="baiten-mini-photo"
                  decoding="async"
                  src={heroSrc}
                />
              ) : null}
              <p className="baiten-mini-copy">{leadSummary}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SportsFoldedFront({
  title,
  leadTitle,
  secondaryTitle,
  heroSrc,
}: {
  title: string;
  leadTitle: string;
  secondaryTitle?: string;
  heroSrc?: string;
}): JSX.Element {
  const shortLead = leadTitle.split("！")[0] ?? leadTitle;
  const impactSub = leadTitle.includes("！") ? `${shortLead}！` : shortLead;
  const verticalRight = leadTitle.includes("！")
    ? leadTitle.split("！")[1] || secondaryTitle || "新記録達成へ"
    : (secondaryTitle ?? "劇的勝利へ");

  return (
    <div className="baiten-mini-sports">
      <div className="baiten-mini-sports__banner">{title}</div>
      <div className="baiten-mini-sports__grid">
        <div className="baiten-mini-sports__left">
          <div className="baiten-mini-sports__yellow">{impactSub}</div>
          {heroSrc ? (
            <img
              alt=""
              className="baiten-mini-sports__photo"
              decoding="async"
              src={heroSrc}
            />
          ) : null}
        </div>
        <div className="baiten-mini-sports__red-v">{verticalRight}</div>
      </div>
    </div>
  );
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${Number(parts[1])}月${Number(parts[2])}日`;
}
