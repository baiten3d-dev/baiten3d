import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Newspaper,
  Search,
  X,
} from "lucide-react";
import {
  type CSSProperties,
  type JSX,
  type TouchEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  publicationStyleToCssVars,
  resolvePublicationStyle,
} from "../../domain/publicationStyle";
import {
  chunkRackRows,
  isSafeNavigationHref,
  type RackSlotItem,
  resolveRackSlots,
} from "../../domain/rack";
import type {
  ComposedEdition,
  ComposedPublication,
  ComposedSite,
  SiteLink,
  SiteNavigationConfig,
} from "../../domain/types";
import foldedPaperUrl from "../../site/art/folded-newsprint-blank.avif";
import kioskBgUrl from "../../site/art/kiosk-bg.avif";
import kioskPlaqueUrl from "../../site/art/kiosk-plaque.avif";
import kioskRackBodyUrl from "../../site/art/kiosk-rack-body.avif";
import kioskRackWiresUrl from "../../site/art/kiosk-rack-wires.avif";
import kioskWireSlotUrl from "../../site/art/kiosk-wire-slot.avif";
import magazineCoverPlateLtrUrl from "../../site/art/magazine-cover-plate-ltr.avif";
import magazineCoverPlateRtlUrl from "../../site/art/magazine-cover-plate-rtl.avif";
import magazineRackBodyUrl from "../../site/art/magazine-rack-body.avif";
import magazineRackGuardUrl from "../../site/art/magazine-rack-guard.avif";
import newsprintTileUrl from "../../site/art/newsprint-grain-tile.avif";

export interface NewsstandViewProps {
  readonly site: ComposedSite;
  readonly assetBase?: string;
  readonly navigation?: SiteNavigationConfig;
  readonly onSelectPublication?: (
    publicationId: string,
    editionId?: string
  ) => void;
  readonly onSelectArticle?: (
    publicationId: string,
    articleSlug: string
  ) => void;
}

type StandDisplayMode = "stand" | "list";

/**
 * 駅の売店（ニューススタンド）3D 陳列ラックビュー。
 *
 * Blender Cycles レンダリングのブラッシュド金属ラック・クローム保持ワイヤー・
 * アルミリベット銘板と、実写古紙テクスチャの二つ折り新聞束をレイヤー合成し、
 * 活字インクを multiply ブレンドで紙繊維へ馴染ませる。
 */
export function NewsstandView({
  site,
  assetBase = "./",
  navigation,
  onSelectPublication,
  onSelectArticle,
}: NewsstandViewProps): JSX.Element {
  const activeNav = navigation ?? site.navigation;
  const [mode, setMode] = useState<StandDisplayMode>("stand");
  const [query, setQuery] = useState("");
  const [activeBayId, setActiveBayId] = useState<"newspaper" | "magazine">(
    () => {
      if (typeof window !== "undefined") {
        const param = new URLSearchParams(window.location.search).get("bay");
        if (param === "magazine") return "magazine";
      }
      return "newspaper";
    }
  );
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const slideRefs = useRef<
    Partial<Record<"newspaper" | "magazine", HTMLElement | null>>
  >({});
  const [activeBayHeight, setActiveBayHeight] = useState<number | null>(null);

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

  const handleOpenPublication = (publicationId: string, editionId?: string) => {
    if (onSelectPublication) {
      if (editionId) {
        onSelectPublication(publicationId, editionId);
      } else {
        onSelectPublication(publicationId);
      }
      return;
    }
    window.location.href = editionId
      ? `${assetBase}${publicationId}/editions/${editionId}/`
      : `${assetBase}${publicationId}/`;
  };

  const handleOpenArticle = (publicationId: string, articleSlug: string) => {
    if (onSelectArticle) {
      onSelectArticle(publicationId, articleSlug);
      return;
    }
    window.location.href = `${assetBase}${publicationId}/${articleSlug}/`;
  };

  const bays = useMemo(() => {
    const newspaperSlots = resolveRackSlots(matchingPublications, "newspaper");
    const magazineSlots = resolveRackSlots(matchingPublications, "magazine");
    const list: {
      readonly id: "newspaper" | "magazine";
      readonly label: string;
      readonly shortLabel: string;
      readonly slots: readonly RackSlotItem[];
    }[] = [];
    if (newspaperSlots.length > 0) {
      list.push({
        id: "newspaper",
        label: "新聞ラック",
        shortLabel: "新聞ラック",
        slots: newspaperSlots,
      });
    }
    if (magazineSlots.length > 0) {
      list.push({
        id: "magazine",
        label: "雑誌・週刊誌ラック",
        shortLabel: "雑誌ラック",
        slots: magazineSlots,
      });
    }
    return list;
  }, [matchingPublications]);

  const activeBayIndex = Math.max(
    0,
    bays.findIndex((bay) => bay.id === activeBayId)
  );
  const resolvedActiveBayId = bays[activeBayIndex]?.id ?? activeBayId;
  const [mountedBays, setMountedBays] = useState<
    ReadonlySet<"newspaper" | "magazine">
  >(() => new Set([resolvedActiveBayId]));

  useEffect(() => {
    setMountedBays((prev) => {
      if (prev.has(resolvedActiveBayId)) return prev;
      const next = new Set(prev);
      next.add(resolvedActiveBayId);
      return next;
    });
  }, [resolvedActiveBayId]);

  useEffect(() => {
    if (mode !== "stand") {
      setActiveBayHeight(null);
      return;
    }
    const target = slideRefs.current[resolvedActiveBayId];
    if (!target) {
      setActiveBayHeight(null);
      return;
    }
    const updateHeight = () => {
      const nextHeight = Math.ceil(target.getBoundingClientRect().height);
      if (nextHeight > 0) {
        setActiveBayHeight(nextHeight);
      }
    };
    updateHeight();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", updateHeight);
      return () => window.removeEventListener("resize", updateHeight);
    }
    const observer = new ResizeObserver(updateHeight);
    observer.observe(target);
    return () => observer.disconnect();
  }, [mode, resolvedActiveBayId]);
  const hasMultipleBays = bays.length > 1;
  const prevBay = activeBayIndex > 0 ? bays[activeBayIndex - 1] : null;
  const nextBay =
    activeBayIndex < bays.length - 1 ? bays[activeBayIndex + 1] : null;

  useEffect(() => {
    if (!hasMultipleBays || mode !== "stand") return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.key === "ArrowRight" && nextBay) {
        event.preventDefault();
        setActiveBayId(nextBay.id);
      } else if (event.key === "ArrowLeft" && prevBay) {
        event.preventDefault();
        setActiveBayId(prevBay.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasMultipleBays, mode, nextBay, prevBay]);

  const handleRackTouchStart = (event: TouchEvent<HTMLElement>) => {
    const touch = event.touches[0];
    if (!touch) return;
    swipeStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleRackTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || !hasMultipleBays) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    if (dx < 0 && nextBay) {
      setActiveBayId(nextBay.id);
    } else if (dx > 0 && prevBay) {
      setActiveBayId(prevBay.id);
    }
  };

  const brandTitle =
    hasMultipleBays && site.title === "本日の新聞" ? "駅売店" : site.title;

  const safeParentLink =
    activeNav?.parentLink && isSafeNavigationHref(activeNav.parentLink.href)
      ? activeNav.parentLink
      : null;
  const safeHeaderLinks = (activeNav?.headerLinks ?? []).filter((link) =>
    isSafeNavigationHref(link.href)
  );
  const safeFooterLinks = (activeNav?.footer?.links ?? []).filter((link) =>
    isSafeNavigationHref(link.href)
  );
  const hasFooter = Boolean(
    activeNav?.footer?.text || safeFooterLinks.length > 0
  );

  return (
    <div
      className="baiten-kiosk"
      data-active-bay={bays[activeBayIndex]?.id ?? "newspaper"}
      style={{
        backgroundImage: `url(${kioskBgUrl})`,
        backgroundPosition:
          hasMultipleBays && activeBayIndex > 0 ? "58% center" : "46% center",
      }}
    >
      <div className="baiten-kiosk__scrim" aria-hidden="true" />

      <header className="baiten-kiosk__topbar">
        <div className="baiten-kiosk__topbar-left">
          {safeParentLink ? (
            <a
              className="baiten-pill baiten-pill--parent"
              href={safeParentLink.href}
              {...(safeParentLink.external
                ? { rel: "noopener noreferrer", target: "_blank" }
                : {})}
            >
              <ArrowLeft aria-hidden="true" size={15} />
              <span>{safeParentLink.label}</span>
            </a>
          ) : null}
          <h1 className="baiten-pill baiten-pill--brand">
            <Newspaper aria-hidden="true" size={17} strokeWidth={1.8} />
            <span>{brandTitle}</span>
          </h1>
        </div>

        <div className="baiten-kiosk__topbar-center">
          {hasMultipleBays && mode === "stand" ? (
            <div
              aria-label="売店ラック切替"
              className="baiten-bay-pills"
              role="tablist"
            >
              {bays.map((bay) => {
                const active = bay.id === bays[activeBayIndex]?.id;
                return (
                  <button
                    aria-selected={active}
                    className={`baiten-bay-pill${active ? " is-active" : ""}`}
                    key={bay.id}
                    onClick={() => setActiveBayId(bay.id)}
                    role="tab"
                    type="button"
                  >
                    {bay.label}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="baiten-kiosk__controls">
          {safeHeaderLinks.length > 0 ? (
            <nav aria-label="補助リンク" className="baiten-kiosk__nav-links">
              {safeHeaderLinks.map((link: SiteLink) => (
                <a
                  className="baiten-kiosk__nav-link"
                  href={link.href}
                  key={`${link.label}-${link.href}`}
                  {...(link.external
                    ? { rel: "noopener noreferrer", target: "_blank" }
                    : {})}
                >
                  <span>{link.label}</span>
                  {link.external ? (
                    <ExternalLink aria-hidden="true" size={12} />
                  ) : null}
                </a>
              ))}
            </nav>
          ) : null}
          <label className="baiten-search" aria-label="記事・新聞社を検索">
            <Search
              aria-hidden="true"
              className="baiten-search__icon"
              size={15}
            />
            <input
              className="baiten-search__input"
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                hasMultipleBays
                  ? "記事・新聞・雑誌を検索"
                  : "記事・新聞社を検索"
              }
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
      </header>

      {normalizedQuery && mode === "stand" ? (
        <div className="baiten-kiosk__status-row">
          <p className="baiten-kiosk__status" aria-live="polite">
            {matchingPublications.length}
            {matchingPublications.some((p) => p.config.format === "magazine")
              ? "媒体"
              : "紙"}
            ・{matchingArticles.length}
            件の記事が見つかりました
          </p>
        </div>
      ) : null}

      {mode === "stand" ? (
        <main
          aria-label="駅売店の陳列ラック"
          className="baiten-rack-stage"
          onTouchEnd={handleRackTouchEnd}
          onTouchStart={handleRackTouchStart}
        >
          {matchingPublications.length === 0 ? (
            <div
              className="baiten-empty-card"
              style={{ backgroundImage: `url(${newsprintTileUrl})` }}
            >
              <p>「{query}」に一致する新聞・記事は見つかりませんでした。</p>
            </div>
          ) : (
            <div
              className="baiten-bay-viewport"
              style={
                activeBayHeight ? { height: `${activeBayHeight}px` } : undefined
              }
            >
              {prevBay ? (
                <button
                  aria-label={`${prevBay.shortLabel}（${prevBay.label}へ移動）`}
                  className="baiten-bay-arrow baiten-bay-arrow--left"
                  onClick={() => setActiveBayId(prevBay.id)}
                  type="button"
                >
                  <ChevronLeft aria-hidden="true" size={18} />
                  <span>{prevBay.shortLabel}</span>
                </button>
              ) : null}

              {nextBay ? (
                <button
                  aria-label={`${nextBay.shortLabel}（${nextBay.label}へ移動）`}
                  className="baiten-bay-arrow baiten-bay-arrow--right"
                  onClick={() => setActiveBayId(nextBay.id)}
                  type="button"
                >
                  <span>{nextBay.shortLabel}</span>
                  <ChevronRight aria-hidden="true" size={18} />
                </button>
              ) : null}

              <div
                className="baiten-bay-track"
                style={{
                  transform: `translateX(-${activeBayIndex * 100}%)`,
                }}
              >
                {bays.map((bay) => {
                  const isMagazineBay = bay.id === "magazine";
                  const isActiveBay = bay.id === resolvedActiveBayId;
                  const rows = chunkRackRows(bay.slots, 4);
                  const isMultiRow = rows.length > 1;
                  return (
                    <section
                      aria-hidden={!isActiveBay}
                      aria-label={bay.label}
                      className={`baiten-bay-slide${isMultiRow ? " is-multi-row" : ""}${isActiveBay ? " is-active" : " is-inactive"}`}
                      inert={!isActiveBay ? true : undefined}
                      key={bay.id}
                      ref={(el) => {
                        slideRefs.current[bay.id] = el;
                      }}
                    >
                      <div
                        className={`baiten-rack-rows${isMultiRow ? " is-multi-row" : ""}`}
                      >
                        {rows.map((rowSlots, rowIdx) => {
                          const isFourSlotDesktop =
                            !isMagazineBay && rowSlots.length === 4;
                          return (
                            <div
                              className={`baiten-rack${isFourSlotDesktop ? " baiten-rack--quad" : ""}${isMagazineBay ? " baiten-rack--magazine" : ""}`}
                              key={`${bay.id}-${rowSlots[0]?.key ?? "empty"}`}
                            >
                              {isFourSlotDesktop ? (
                                <div
                                  aria-hidden="true"
                                  className="baiten-rack__body-art"
                                  style={{
                                    backgroundImage: `url(${kioskRackBodyUrl})`,
                                  }}
                                />
                              ) : isMagazineBay ? (
                                <div
                                  aria-hidden="true"
                                  className="baiten-rack__body-art baiten-rack__body-art--magazine"
                                  style={{
                                    backgroundImage: `url(${magazineRackBodyUrl})`,
                                  }}
                                />
                              ) : null}

                              <div
                                className={`baiten-rack__grid${isMagazineBay ? " baiten-rack__grid--magazine" : ""}`}
                              >
                                {rowSlots.map((slot, idx) =>
                                  isMagazineBay ? (
                                    <MagazineRackSlot
                                      assetBase={assetBase}
                                      defaultHighlighted={
                                        rowIdx === 0 &&
                                        idx === 0 &&
                                        !normalizedQuery
                                      }
                                      edition={slot.edition}
                                      key={slot.key}
                                      loadMedia={
                                        bay.id === resolvedActiveBayId ||
                                        mountedBays.has(bay.id)
                                      }
                                      onOpen={() =>
                                        handleOpenPublication(
                                          slot.publication.config.id,
                                          slot.edition?.id
                                        )
                                      }
                                      publication={slot.publication}
                                    />
                                  ) : (
                                    <FoldedNewspaperSlot
                                      assetBase={assetBase}
                                      defaultHighlighted={
                                        rowIdx === 0 &&
                                        idx === 0 &&
                                        !normalizedQuery
                                      }
                                      key={slot.key}
                                      onOpen={() =>
                                        handleOpenPublication(
                                          slot.publication.config.id,
                                          slot.edition?.id
                                        )
                                      }
                                      publication={slot.publication}
                                      usePerSlotWire={!isFourSlotDesktop}
                                    />
                                  )
                                )}
                              </div>

                              {isFourSlotDesktop ? (
                                <div
                                  aria-hidden="true"
                                  className="baiten-rack__wires-art"
                                  style={{
                                    backgroundImage: `url(${kioskRackWiresUrl})`,
                                  }}
                                />
                              ) : isMagazineBay ? (
                                <div
                                  aria-hidden="true"
                                  className="baiten-rack__guard-art"
                                  style={{
                                    backgroundImage: `url(${magazineRackGuardUrl})`,
                                  }}
                                />
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>
            </div>
          )}
        </main>
      ) : (
        <main className="baiten-list-stage" aria-label="全新聞社・記事一覧">
          <div
            className="baiten-index-sheet"
            style={{ backgroundImage: `url(${newsprintTileUrl})` }}
          >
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
                        className="baiten-badge baiten-badge--publication"
                        style={
                          publicationStyleToCssVars(
                            resolvePublicationStyle(publication.config)
                          ) as CSSProperties
                        }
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

      {hasFooter ? (
        <footer
          className={`baiten-kiosk-footer${mode === "stand" ? " is-stand" : " is-list"}`}
        >
          {activeNav?.footer?.text ? (
            <span className="baiten-kiosk-footer__text">
              {activeNav.footer.text}
            </span>
          ) : null}
          {safeFooterLinks.length > 0 ? (
            <nav
              aria-label="フッターリンク"
              className="baiten-kiosk-footer__links"
            >
              {safeFooterLinks.map((link: SiteLink) => (
                <a
                  className="baiten-kiosk-footer__link"
                  href={link.href}
                  key={`${link.label}-${link.href}`}
                  {...(link.external
                    ? { rel: "noopener noreferrer", target: "_blank" }
                    : {})}
                >
                  <span>{link.label}</span>
                  {link.external ? (
                    <ExternalLink aria-hidden="true" size={11} />
                  ) : null}
                </a>
              ))}
            </nav>
          ) : null}
        </footer>
      ) : null}
    </div>
  );
}

interface MagazineRackSlotProps {
  readonly publication: ComposedPublication;
  readonly edition?: ComposedEdition;
  readonly assetBase: string;
  readonly defaultHighlighted: boolean;
  readonly loadMedia?: boolean;
  readonly onOpen: () => void;
}

function MagazineRackSlot({
  publication,
  edition,
  assetBase,
  defaultHighlighted,
  loadMedia = true,
  onOpen,
}: MagazineRackSlotProps): JSX.Element {
  const { config, latestEdition, allArticles, readingDirection } = publication;
  const targetEdition = edition ?? latestEdition;
  const pubStyle = useMemo(() => resolvePublicationStyle(config), [config]);
  const styleVars = useMemo(
    () => publicationStyleToCssVars(pubStyle),
    [pubStyle]
  );
  const cover = config.cover;
  const lead = targetEdition?.leadArticle ?? allArticles[0];
  const heroPath = cover?.heroImage ?? lead?.heroImage;
  const heroSrc = heroPath ? `${assetBase}${config.id}/${heroPath}` : undefined;
  const showOverlay = cover?.overlay === true || !heroSrc;
  const logoStyle = cover?.logoStyle ?? "bold-banner";
  const badge = edition?.label ?? cover?.badge ?? targetEdition?.label ?? "";
  const plaqueLabel = edition
    ? `${config.category}・${edition.label}`
    : config.category;
  const tagline = cover?.tagline ?? lead?.title ?? config.description ?? "";
  const sublines = cover?.sublines ?? [];
  const coverPlateUrl =
    readingDirection === "rtl"
      ? magazineCoverPlateRtlUrl
      : magazineCoverPlateLtrUrl;

  return (
    <div className="baiten-slot baiten-slot--magazine">
      <div className="baiten-slot__pocket baiten-slot__pocket--magazine">
        <button
          aria-label={`${config.title}（${config.category}）を開く`}
          className={`baiten-mag-card baiten-mag-card--${logoStyle}${showOverlay ? " has-overlay" : " is-artwork-only"}${defaultHighlighted ? " is-featured" : ""}`}
          data-binding={config.binding ?? "perfect"}
          data-paper-finish={config.paperFinish ?? "matte"}
          data-reading-direction={readingDirection}
          onClick={onOpen}
          style={styleVars as CSSProperties}
          title={`${config.title}（${config.category}）を開く`}
          type="button"
        >
          {/* Blender 実レンダリングの物理本シェル（小口の紙束積層＋接地影） */}
          {loadMedia ? (
            <img
              alt=""
              aria-hidden="true"
              className="baiten-mag-card__plate"
              decoding="async"
              height={640}
              loading="lazy"
              src={coverPlateUrl}
              width={480}
            />
          ) : null}

          <span className="baiten-mag-card__face">
            {heroSrc && loadMedia ? (
              <img
                alt={config.title}
                className="baiten-mag-card__photo"
                decoding="async"
                height={1200}
                loading="lazy"
                src={heroSrc}
                width={896}
              />
            ) : null}
            {showOverlay ? (
              <div aria-hidden="true" className="baiten-mag-card__scrim" />
            ) : null}
            <div aria-hidden="true" className="baiten-mag-card__sheen" />
            <div aria-hidden="true" className="baiten-mag-card__spine" />

            {showOverlay ? (
              <div className="baiten-mag-card__content">
                <div className="baiten-mag-card__top">
                  <div className="baiten-mag-card__logo">{config.title}</div>
                  {badge ? (
                    <span className="baiten-mag-card__badge">{badge}</span>
                  ) : null}
                </div>

                <div className="baiten-mag-card__bottom">
                  {tagline ? (
                    <p className="baiten-mag-card__tagline">{tagline}</p>
                  ) : null}
                  {sublines.length > 0 ? (
                    <ul className="baiten-mag-card__sublines">
                      {sublines.slice(0, 2).map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            ) : (
              <span className="baiten-sr-only">{config.title}</span>
            )}
          </span>
        </button>
      </div>

      <div className="baiten-slot__ledge">
        <span
          className="baiten-plate"
          style={{ backgroundImage: `url(${kioskPlaqueUrl})` }}
        >
          <span className="baiten-plate__label">{plaqueLabel}</span>
        </span>
      </div>
    </div>
  );
}

interface FoldedNewspaperSlotProps {
  readonly publication: ComposedPublication;
  readonly assetBase: string;
  readonly defaultHighlighted: boolean;
  readonly usePerSlotWire: boolean;
  readonly onOpen: () => void;
}

function FoldedNewspaperSlot({
  publication,
  assetBase,
  defaultHighlighted,
  usePerSlotWire,
  onOpen,
}: FoldedNewspaperSlotProps): JSX.Element {
  const { config, latestEdition } = publication;
  const lead = latestEdition?.leadArticle ?? publication.allArticles[0];
  const secondary = publication.allArticles[1];
  const third = publication.allArticles[2];
  const heroSrc = lead?.heroImage
    ? `${assetBase}${config.id}/${lead.heroImage}`
    : undefined;
  const denseBody = buildDenseNewsprintText(
    lead?.summary,
    lead?.body,
    secondary?.summary,
    third?.summary
  );

  const pubStyle = useMemo(() => resolvePublicationStyle(config), [config]);
  const styleVars = useMemo(
    () => publicationStyleToCssVars(pubStyle),
    [pubStyle]
  );

  return (
    <div className="baiten-slot">
      <div className="baiten-slot__pocket">
        <button
          className={`baiten-folded${defaultHighlighted ? " is-featured" : ""}`}
          data-kiosk-preview={pubStyle.kioskPreview}
          data-photo-treatment={pubStyle.photoTreatment}
          onClick={onOpen}
          style={styleVars as CSSProperties}
          title={`${config.title}（${config.category}）を開く`}
          type="button"
        >
          {/* 実写古紙テクスチャ＋3D多層シートの物理新聞紙プレート */}
          <div
            aria-hidden="true"
            className="baiten-folded__paper-plate"
            style={{ backgroundImage: `url(${foldedPaperUrl})` }}
          />
          {/* インク層（mix-blend-mode: multiply で古紙繊維へ印刷インクを馴染ませる） */}
          <div className="baiten-folded__ink">
            {pubStyle.kioskPreview === "impact" ? (
              <ImpactFoldedFront
                denseBody={denseBody}
                editionLabel={latestEdition?.label ?? config.category}
                heroSrc={heroSrc}
                kicker={lead?.kicker}
                leadTitle={lead?.title ?? config.title}
                secondaryTitle={secondary?.title}
                title={config.title}
              />
            ) : (
              <BroadsheetFoldedFront
                columnTitle={secondary?.title}
                denseBody={denseBody}
                editionLabel={latestEdition?.label ?? "最新号"}
                heroSrc={heroSrc}
                leadSubtitle={lead?.subtitle}
                leadTitle={lead?.title ?? config.title}
                photoTreatment={pubStyle.photoTreatment}
                showChart={pubStyle.kioskPreview === "ledger"}
                title={config.title}
              />
            )}
          </div>
        </button>

        {/* モバイル2x2・絞り込み表示時の個別クロームワイヤー */}
        <img
          alt=""
          aria-hidden="true"
          className={`baiten-slot__wire${usePerSlotWire ? " is-always-visible" : ""}`}
          decoding="async"
          height={260}
          src={kioskWireSlotUrl}
          width={640}
        />
      </div>

      <div className="baiten-slot__ledge">
        <span
          className="baiten-plate"
          style={{ backgroundImage: `url(${kioskPlaqueUrl})` }}
        >
          <span className="baiten-plate__label">{config.category}</span>
        </span>
      </div>
    </div>
  );
}

function BroadsheetFoldedFront({
  title,
  photoTreatment,
  editionLabel,
  leadTitle,
  leadSubtitle,
  columnTitle,
  denseBody,
  heroSrc,
  showChart,
}: {
  title: string;
  photoTreatment: string;
  editionLabel: string;
  leadTitle: string;
  leadSubtitle?: string;
  columnTitle?: string;
  denseBody: string;
  heroSrc?: string;
  showChart: boolean;
}): JSX.Element {
  return (
    <div className="baiten-mini-paper">
      <div className="baiten-mini-paper__meta">
        <span>{title}</span>
        <span>{editionLabel}</span>
      </div>
      <div className="baiten-mini-paper__top">
        <div className="baiten-mini-rail">
          <div className="baiten-mini-masthead">{title}</div>
          {columnTitle ? (
            <div className="baiten-mini-side-col">
              <span className="baiten-mini-side-col__title">{columnTitle}</span>
              <span className="baiten-mini-side-col__text">
                {denseBody.slice(0, 72)}
              </span>
            </div>
          ) : null}
        </div>
        <div className="baiten-mini-paper__main">
          <div className="baiten-mini-headline-h">{leadTitle}</div>
          <div className="baiten-mini-paper__body-grid">
            {leadSubtitle ? (
              <div className="baiten-mini-subhead-v">{leadSubtitle}</div>
            ) : null}
            <div className="baiten-mini-visual-col">
              {showChart ? (
                <svg
                  aria-hidden="true"
                  className="baiten-mini-chart"
                  viewBox="0 0 180 108"
                >
                  <line
                    x1="20"
                    y1="88"
                    x2="170"
                    y2="88"
                    stroke="#2c2b28"
                    strokeWidth="1"
                  />
                  <line
                    x1="20"
                    y1="12"
                    x2="20"
                    y2="88"
                    stroke="#2c2b28"
                    strokeWidth="1"
                  />
                  <line
                    x1="20"
                    y1="64"
                    x2="170"
                    y2="64"
                    stroke="#999284"
                    strokeDasharray="2 2"
                    strokeWidth="0.7"
                  />
                  <line
                    x1="20"
                    y1="38"
                    x2="170"
                    y2="38"
                    stroke="#999284"
                    strokeDasharray="2 2"
                    strokeWidth="0.7"
                  />
                  <polyline
                    fill="none"
                    points="26,76 52,66 78,69 104,48 130,36 162,18"
                    stroke="#244734"
                    strokeWidth="2.1"
                  />
                  <polyline
                    fill="none"
                    points="26,82 52,74 78,73 104,60 130,52 162,38"
                    stroke="#484641"
                    strokeWidth="1.4"
                  />
                  <text x="24" y="100" fontSize="8" fill="#46433e">
                    1月
                  </text>
                  <text x="66" y="100" fontSize="8" fill="#46433e">
                    4月
                  </text>
                  <text x="108" y="100" fontSize="8" fill="#46433e">
                    8月
                  </text>
                  <text x="146" y="100" fontSize="8" fill="#46433e">
                    11月
                  </text>
                </svg>
              ) : heroSrc ? (
                <img
                  alt=""
                  className="baiten-mini-photo"
                  data-photo-treatment={photoTreatment}
                  decoding="async"
                  height={600}
                  src={heroSrc}
                  width={800}
                />
              ) : null}
              <div className="baiten-mini-columns">
                <p className="baiten-mini-copy">{denseBody}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ImpactFoldedFront({
  title,
  editionLabel,
  kicker,
  leadTitle,
  secondaryTitle,
  heroSrc,
  denseBody,
}: {
  title: string;
  editionLabel: string;
  kicker?: string;
  leadTitle: string;
  secondaryTitle?: string;
  heroSrc?: string;
  denseBody: string;
}): JSX.Element {
  const shortLead = leadTitle.split("！")[0] ?? leadTitle;
  const impactSub = leadTitle.includes("！") ? `${shortLead}！` : shortLead;
  const verticalRight = leadTitle.includes("！")
    ? leadTitle.split("！")[1] || secondaryTitle || title
    : (secondaryTitle ?? title);

  return (
    <div className="baiten-mini-impact">
      <div className="baiten-mini-impact__banner">{title}</div>
      <div className="baiten-mini-impact__grid">
        <div className="baiten-mini-impact__left">
          <div className="baiten-mini-impact__highlight">{impactSub}</div>
          {heroSrc ? (
            <img
              alt=""
              className="baiten-mini-impact__photo"
              decoding="async"
              height={600}
              src={heroSrc}
              width={800}
            />
          ) : null}
          <div className="baiten-mini-impact__ticker">
            <span className="baiten-mini-impact__badge">
              {kicker || editionLabel}
            </span>
            <p className="baiten-mini-impact__copy">
              {denseBody.slice(0, 120)}
            </p>
          </div>
        </div>
        <div className="baiten-mini-impact__accent-v">{verticalRight}</div>
      </div>
    </div>
  );
}

function buildDenseNewsprintText(
  ...sources: readonly (string | undefined)[]
): string {
  return sources
    .filter((s): s is string => Boolean(s))
    .join(" ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#*_`[\]()|>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatShortDate(isoDate: string): string {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  return `${Number(parts[1])}月${Number(parts[2])}日`;
}
