import {
  ChevronLeft,
  ChevronRight,
  List,
  Minus,
  Newspaper,
  Plus,
  Search,
  Store,
} from "lucide-react";
import {
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type TouchEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  Article,
  ComposedEdition,
  ComposedPublication,
  ComposedSheet,
  PlacedBlock,
  ReadingScene,
} from "../../domain/types";
import mobileSheetPlateUrl from "../../site/art/mobile-sheet-blank.webp";
import spreadPlateUrl from "../../site/art/spread-newsprint-blank.webp";
import { ArticleFocusView } from "./ArticleFocusView";
import { BackNumberDrawer } from "./BackNumberDrawer";
import { FigureLightbox, type LightboxPayload } from "./FigureLightbox";
import { NewspaperTurn3D } from "./NewspaperTurn3D";
import { OpticalLoupe } from "./OpticalLoupe";
import { PaperSearchDialog, SheetListDrawer } from "./ReaderOverlays";
import { READING_SCENES } from "./scenes";

const ZOOM_STEPS = [130, 150, 180, 210] as const;

export interface NewspaperViewerProps {
  readonly publication: ComposedPublication;
  readonly assetBase?: string;
  readonly initialEditionId?: string;
  readonly initialArticleSlug?: string;
  readonly sceneOverride?: ReadingScene;
  readonly entryZoomAnimation?: "subtle" | "none";
  readonly previewTurnProgress?: number;
  readonly onBackToStand?: () => void;
  readonly onOpenBackNumbers?: () => void;
  readonly onOpenSearch?: () => void;
  readonly onOpenSheetList?: () => void;
  readonly onOpenArchive?: () => void;
  readonly onSelectEdition?: (editionId: string) => void;
  readonly onSelectArticle?: (articleSlug: string) => void;
}

/**
 * Baiten3D の完全縦書き・右開き 3D 新聞ビューア。
 *
 * 実写古紙プレート（見開き・モバイル四つ折り）の上に、
 * 3 背景シーン（朝の食卓・喫茶店・夜のデスク）× 4 新聞社テーマ
 * （IT/一般紙・スポーツ紙・経済紙・カルチャー紙）の縦書き活字を
 * multiply ブレンドで組み込み、本物の新聞紙の質感と密度を実現する。
 */
export function NewspaperViewer({
  publication,
  assetBase = "./",
  initialEditionId,
  initialArticleSlug,
  sceneOverride,
  entryZoomAnimation = "subtle",
  previewTurnProgress,
  onBackToStand,
  onOpenBackNumbers,
  onOpenSearch,
  onOpenSheetList,
  onOpenArchive,
  onSelectEdition,
  onSelectArticle,
}: NewspaperViewerProps): JSX.Element {
  const [selectedEditionId, setSelectedEditionId] = useState<
    string | undefined
  >(initialEditionId);

  const activeEdition: ComposedEdition | null = useMemo(() => {
    const targetId = selectedEditionId ?? initialEditionId;
    if (targetId) {
      const found = publication.editions.find((e) => e.id === targetId);
      if (found) return found;
    }
    return publication.latestEdition ?? publication.editions[0] ?? null;
  }, [publication, selectedEditionId, initialEditionId]);

  const sheets = activeEdition?.sheets ?? publication.sheets;
  const [spreadIndex, setSpreadIndex] = useState(0);
  const [focusedSlug, setFocusedSlug] = useState<string | null>(
    initialArticleSlug ?? null
  );
  const [magnifierOn, setMagnifierOn] = useState(false);
  const [zoomStepIdx, setZoomStepIdx] = useState(2); // 既定 180%
  const [tocOpen, setTocOpen] = useState(false);
  const [backNumbersOpen, setBackNumbersOpen] = useState(false);
  const [sheetListOpen, setSheetListOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [turning, setTurning] = useState<{
    readonly direction: "next" | "prev";
    readonly targetSpread: number;
  } | null>(null);
  const [lightbox, setLightbox] = useState<LightboxPayload | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const resolvedPreviewTurn = useMemo(() => {
    if (previewTurnProgress !== undefined) return previewTurnProgress;
    if (typeof window !== "undefined") {
      const param = new URLSearchParams(window.location.search).get(
        "previewTurn"
      );
      if (param !== null) {
        const parsed = Number(param);
        if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 1) return parsed;
      }
    }
    return undefined;
  }, [previewTurnProgress]);

  // 虫眼鏡レンズの位置（見開き内の正規化座標）と実寸計測
  const broadsheetRef = useRef<HTMLDivElement | null>(null);
  const [stageBox, setStageBox] = useState({ width: 1580, height: 860 });
  const [loupeRatio, setLoupeRatio] = useState({ rx: 0.37, ry: 0.45 });

  useEffect(() => {
    if (focusedSlug) return;
    const el = broadsheetRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBox({ width: rect.width, height: rect.height });
      }
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [focusedSlug]);

  // Escape キーで段階的に閉じる（目次 → ライトボックス → 記事拡大 → 虫眼鏡）
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (tocOpen) {
        setTocOpen(false);
      } else if (lightbox) {
        setLightbox(null);
      } else if (focusedSlug) {
        setFocusedSlug(null);
      } else if (magnifierOn) {
        setMagnifierOn(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tocOpen, lightbox, focusedSlug, magnifierOn]);

  const totalSheets = Math.max(1, sheets.length);
  const totalSpreads = Math.max(1, Math.ceil(totalSheets / 2));
  const safeSpreadIndex = Math.min(spreadIndex, totalSpreads - 1);

  // 右開き：右ページ＝奇数面(1,3,5...)、左ページ＝偶数面(2,4,6...)
  const rightSheet = sheets[safeSpreadIndex * 2] ?? null;
  const leftSheet = sheets[safeSpreadIndex * 2 + 1] ?? null;

  const editionArticles = useMemo(() => {
    const ordered: Array<{ article: Article; page: number }> = [];
    const seen = new Set<string>();
    for (const s of sheets) {
      for (const b of s.blocks) {
        if (!seen.has(b.article.slug)) {
          seen.add(b.article.slug);
          ordered.push({ article: b.article, page: s.page });
        }
      }
    }
    for (const a of publication.allArticles) {
      if (!seen.has(a.slug)) {
        seen.add(a.slug);
        ordered.push({ article: a, page: 1 });
      }
    }
    return ordered;
  }, [sheets, publication.allArticles]);

  const focusedBlock = useMemo(
    () => findBlockBySlug(sheets, publication.allArticles, focusedSlug),
    [sheets, publication.allArticles, focusedSlug]
  );

  const focusedArticleIndex = useMemo(
    () =>
      focusedBlock
        ? editionArticles.findIndex(
            (item) => item.article.slug === focusedBlock.article.slug
          )
        : -1,
    [editionArticles, focusedBlock]
  );

  const nextArticleEntry =
    focusedArticleIndex >= 0 && focusedArticleIndex + 1 < editionArticles.length
      ? editionArticles[focusedArticleIndex + 1]
      : null;
  const prevArticleEntry =
    focusedArticleIndex > 0 ? editionArticles[focusedArticleIndex - 1] : null;
  const focusedPageNum =
    focusedArticleIndex >= 0
      ? (editionArticles[focusedArticleIndex]?.page ?? 1)
      : 1;

  const sceneKey = sceneOverride ?? publication.config.scene;
  const scenePreset = READING_SCENES[sceneKey];

  const canGoNext = safeSpreadIndex < totalSpreads - 1;
  const canGoPrev = safeSpreadIndex > 0;

  const triggerTurn = useCallback(
    (direction: "next" | "prev") => {
      if (turning || focusedSlug) return;
      const targetSpread =
        direction === "next"
          ? Math.min(totalSpreads - 1, safeSpreadIndex + 1)
          : Math.max(0, safeSpreadIndex - 1);
      if (targetSpread === safeSpreadIndex) return;
      setMagnifierOn(false);
      setTurning({ direction, targetSpread });
    },
    [turning, focusedSlug, totalSpreads, safeSpreadIndex]
  );

  const handleTurnComplete = useCallback(() => {
    setTurning((current) => {
      if (current) {
        setSpreadIndex(current.targetSpread);
      }
      return null;
    });
  }, []);

  // 矢印キーでの右開きページ送り（左＝次の面、右＝前の面）
  useEffect(() => {
    if (
      focusedSlug ||
      backNumbersOpen ||
      sheetListOpen ||
      searchOpen ||
      lightbox
    ) {
      return;
    }
    const onArrow = (event: globalThis.KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        triggerTurn("next");
      } else if (event.key === "ArrowRight") {
        triggerTurn("prev");
      }
    };
    window.addEventListener("keydown", onArrow);
    return () => window.removeEventListener("keydown", onArrow);
  }, [
    focusedSlug,
    backNumbersOpen,
    sheetListOpen,
    searchOpen,
    lightbox,
    triggerTurn,
  ]);

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const startX = touchStartXRef.current;
    const endX = event.changedTouches[0]?.clientX ?? null;
    touchStartXRef.current = null;
    if (startX === null || endX === null) return;
    const dx = endX - startX;
    if (Math.abs(dx) < 48) return;
    // 右開き：左→右へスワイプで次の面へめくる、右→左へスワイプで前の面へ戻す
    if (dx > 0) {
      triggerTurn("next");
    } else {
      triggerTurn("prev");
    }
  };

  const pageRangeLabel = leftSheet
    ? `${rightSheet?.page ?? 1}–${leftSheet.page}面 / 全${totalSheets}面`
    : `${rightSheet?.page ?? 1}面 / 全${totalSheets}面`;

  const zoomPercent = ZOOM_STEPS[zoomStepIdx] ?? 180;

  const handleOpenArticle = (slug: string) => {
    setMagnifierOn(false);
    setTocOpen(false);
    setFocusedSlug(slug);
    onSelectArticle?.(slug);
  };

  const handleBroadsheetPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!magnifierOn || !broadsheetRef.current) return;
    const rect = broadsheetRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const rx = Math.max(
      0.12,
      Math.min(0.88, (event.clientX - rect.left) / rect.width)
    );
    const ry = Math.max(
      0.16,
      Math.min(0.84, (event.clientY - rect.top) / rect.height)
    );
    setLoupeRatio({ rx, ry });
  };

  const handleLoupeActivate = (clientX: number, clientY: number) => {
    if (
      clientX > 0 &&
      clientY > 0 &&
      typeof document.elementsFromPoint === "function"
    ) {
      const elements = document.elementsFromPoint(clientX, clientY);
      for (const el of elements) {
        const hit = (el as HTMLElement).closest?.("[data-article-slug]");
        const slug = hit?.getAttribute("data-article-slug");
        if (slug) {
          handleOpenArticle(slug);
          return;
        }
      }
    }
    const fallbackSlug =
      leftSheet?.blocks[0]?.article.slug ??
      rightSheet?.blocks[0]?.article.slug ??
      publication.allArticles[0]?.slug;
    if (fallbackSlug) {
      handleOpenArticle(fallbackSlug);
    }
  };

  const openFigureFromElement = (
    figureEl: HTMLElement,
    articleTitle: string
  ) => {
    const kindAttr = figureEl.getAttribute("data-figure-kind");
    const kind =
      kindAttr === "code" ||
      kindAttr === "table" ||
      kindAttr === "mermaid" ||
      kindAttr === "image"
        ? kindAttr
        : "image";
    const imgEl = figureEl.querySelector("img");
    const codeEl = figureEl.querySelector("code");

    setLightbox({
      kind,
      title: `${articleTitle} — 図表拡大`,
      src: imgEl?.getAttribute("src") ?? undefined,
      alt: imgEl?.getAttribute("alt") ?? undefined,
      html: imgEl ? undefined : figureEl.innerHTML,
      copyText: codeEl?.textContent ?? undefined,
    });
  };

  const handleFigureClick = (
    event: MouseEvent<HTMLElement>,
    articleTitle: string
  ) => {
    const target = event.target as HTMLElement | null;
    const figureEl = target?.closest(".baiten-figure") as HTMLElement | null;
    if (!figureEl) return;
    event.stopPropagation();
    openFigureFromElement(figureEl, articleTitle);
  };

  const handleFigureKeyDown = (
    event: KeyboardEvent<HTMLElement>,
    articleTitle: string
  ) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const target = event.target as HTMLElement | null;
    const figureEl = target?.closest(".baiten-figure") as HTMLElement | null;
    if (!figureEl) return;
    event.preventDefault();
    event.stopPropagation();
    openFigureFromElement(figureEl, articleTitle);
  };

  return (
    <section
      aria-label={publication.config.title}
      className={`baiten-viewer baiten-viewer--${publication.config.theme}`}
      data-scene={sceneKey}
      data-theme={publication.config.theme}
      data-writing-mode={publication.writingMode}
      dir={publication.readingDirection}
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

      {/* 単一読書モードのクリーンなトップバー（「眺める」トグルなし） */}
      <header className="baiten-reader-topbar" dir="ltr">
        <div className="baiten-reader-topbar__left">
          {focusedBlock ? (
            <button
              className="baiten-glass-btn"
              onClick={() => setFocusedSlug(null)}
              type="button"
            >
              <ChevronLeft aria-hidden="true" size={16} />
              <span>紙面全体へ戻る</span>
            </button>
          ) : (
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
              <span>売店へ戻る</span>
            </button>
          )}
        </div>

        <div className="baiten-reader-topbar__center">
          <div
            aria-label="閲覧モード切替"
            className="baiten-segmented baiten-segmented--reader"
            role="tablist"
          >
            <button
              aria-selected={!magnifierOn && !focusedBlock}
              className={`baiten-segmented__btn${!magnifierOn && !focusedBlock ? " is-active" : ""}`}
              onClick={() => {
                setFocusedSlug(null);
                setMagnifierOn(false);
              }}
              role="tab"
              type="button"
            >
              全体
            </button>
            <button
              aria-selected={magnifierOn && !focusedBlock}
              className={`baiten-segmented__btn${magnifierOn && !focusedBlock ? " is-active" : ""}`}
              onClick={() => {
                setFocusedSlug(null);
                setMagnifierOn(true);
              }}
              role="tab"
              type="button"
            >
              虫眼鏡
            </button>
            {focusedBlock ? (
              <button
                aria-selected={true}
                className="baiten-segmented__btn is-active"
                role="tab"
                type="button"
              >
                記事拡大
              </button>
            ) : null}
          </div>
        </div>

        <div className="baiten-reader-topbar__right">
          {focusedBlock ? (
            <>
              <fieldset
                aria-label="拡大倍率調整"
                className="baiten-zoom-stepper"
              >
                <button
                  aria-label="文字を縮小"
                  className="baiten-zoom-stepper__btn"
                  disabled={zoomStepIdx === 0}
                  onClick={() => setZoomStepIdx((idx) => Math.max(0, idx - 1))}
                  type="button"
                >
                  <Minus aria-hidden="true" size={14} />
                </button>
                <span className="baiten-zoom-stepper__value">
                  {zoomPercent}%
                </span>
                <button
                  aria-label="文字を拡大"
                  className="baiten-zoom-stepper__btn"
                  disabled={zoomStepIdx === ZOOM_STEPS.length - 1}
                  onClick={() =>
                    setZoomStepIdx((idx) =>
                      Math.min(ZOOM_STEPS.length - 1, idx + 1)
                    )
                  }
                  type="button"
                >
                  <Plus aria-hidden="true" size={14} />
                </button>
              </fieldset>
              <button
                aria-expanded={tocOpen}
                className="baiten-glass-btn"
                onClick={() => setTocOpen((open) => !open)}
                type="button"
              >
                <List aria-hidden="true" size={15} />
                <span>目次</span>
              </button>
            </>
          ) : (
            <>
              {publication.editions.length > 0 ? (
                <button
                  aria-expanded={backNumbersOpen}
                  className={`baiten-glass-btn${backNumbersOpen ? " is-highlighted" : ""}`}
                  onClick={() => {
                    if (onOpenBackNumbers) {
                      onOpenBackNumbers();
                    } else {
                      setBackNumbersOpen(true);
                    }
                  }}
                  type="button"
                >
                  <Newspaper aria-hidden="true" size={15} />
                  <span>バックナンバー</span>
                </button>
              ) : null}
              <button
                aria-label="検索"
                className="baiten-glass-btn"
                onClick={() => {
                  if (onOpenSearch) {
                    onOpenSearch();
                  } else {
                    setSearchOpen(true);
                  }
                }}
                type="button"
              >
                <Search aria-hidden="true" size={15} />
                <span className="baiten-glass-btn__label">検索</span>
              </button>
              <button
                className="baiten-glass-btn baiten-glass-btn--desktop-only"
                onClick={() => {
                  if (onOpenSheetList) {
                    onOpenSheetList();
                  } else {
                    setSheetListOpen(true);
                  }
                }}
                type="button"
              >
                <List aria-hidden="true" size={15} />
                <span>紙面一覧</span>
              </button>
            </>
          )}
        </div>
      </header>

      <main className="baiten-stage">
        {focusedBlock ? (
          <ArticleFocusView
            article={focusedBlock.article}
            assetBase={assetBase}
            edition={activeEdition}
            entryZoomAnimation={entryZoomAnimation}
            neighborArticle={
              nextArticleEntry?.article ?? prevArticleEntry?.article ?? null
            }
            onCloseToc={() => setTocOpen(false)}
            onFigureClick={handleFigureClick}
            onFigureKeyDown={handleFigureKeyDown}
            publication={publication}
            tocOpen={tocOpen}
            zoomPercent={zoomPercent}
          />
        ) : (
          <div
            className={`baiten-broadsheet baiten-broadsheet--${publication.config.theme} baiten-broadsheet--scene-${sceneKey}${magnifierOn ? " is-magnifier-active" : ""}`}
            data-mode={magnifierOn ? "magnifier" : "overview"}
            onPointerMove={handleBroadsheetPointerMove}
            onTouchEnd={handleTouchEnd}
            onTouchStart={handleTouchStart}
            ref={broadsheetRef}
          >
            <BroadsheetSpreadContent
              activeEdition={activeEdition}
              assetBase={assetBase}
              leftSheet={leftSheet}
              onFigureClick={handleFigureClick}
              onFigureKeyDown={handleFigureKeyDown}
              onSelectArticle={handleOpenArticle}
              publication={publication}
              rightSheet={rightSheet}
            />

            {/* 紙端クリックめくりゾーン（右開き：左端クリック＝次面へ、右端クリック＝前面へ） */}
            {canGoNext && !magnifierOn ? (
              <button
                aria-label="左端をクリックして次の面へめくる"
                className="baiten-edge-turn baiten-edge-turn--left"
                onClick={() => triggerTurn("next")}
                type="button"
              />
            ) : null}
            {canGoPrev && !magnifierOn ? (
              <button
                aria-label="右端をクリックして前の面へ戻す"
                className="baiten-edge-turn baiten-edge-turn--right"
                onClick={() => triggerTurn("prev")}
                type="button"
              />
            ) : null}

            {/* Three.js 遅延読込の右開き 3D 紙面めくりオーバーレイ */}
            {turning || resolvedPreviewTurn !== undefined ? (
              <NewspaperTurn3D
                backSheet={
                  sheets[
                    (turning ? turning.targetSpread : safeSpreadIndex + 1) * 2
                  ] ?? leftSheet
                }
                direction={turning?.direction ?? "next"}
                frontSheet={leftSheet ?? rightSheet}
                onComplete={handleTurnComplete}
                publicationTitle={publication.config.title}
                staticProgress={resolvedPreviewTurn}
              />
            ) : null}

            {/* 手前・大きめ光学虫眼鏡（PC専用：画面高の約50%サイズで8行分くっきり拡大） */}
            {magnifierOn ? (
              <OpticalLoupe
                diameter={Math.round(
                  Math.max(320, Math.min(510, stageBox.height * 0.56))
                )}
                onActivate={handleLoupeActivate}
                stageHeight={stageBox.height}
                stageWidth={stageBox.width}
                x={loupeRatio.rx * stageBox.width}
                y={loupeRatio.ry * stageBox.height}
                zoom={2.15}
              >
                <BroadsheetSpreadContent
                  activeEdition={activeEdition}
                  assetBase={assetBase}
                  leftSheet={leftSheet}
                  onFigureClick={handleFigureClick}
                  onFigureKeyDown={handleFigureKeyDown}
                  onSelectArticle={handleOpenArticle}
                  publication={publication}
                  rightSheet={rightSheet}
                />
              </OpticalLoupe>
            ) : null}
          </div>
        )}
      </main>

      {/* ボトムナビゲーション（記事フォーカス時は記事移動、全体/虫眼鏡時は右開き面送り） */}
      <footer className="baiten-reader-bottombar" dir="ltr">
        {focusedBlock ? (
          <div className="baiten-bottom-pill baiten-bottom-pill--focus">
            <button
              className="baiten-bottom-pill__nav-text"
              disabled={!nextArticleEntry}
              onClick={() =>
                nextArticleEntry &&
                handleOpenArticle(nextArticleEntry.article.slug)
              }
              type="button"
            >
              <ChevronLeft aria-hidden="true" size={15} />
              <span>次の記事へ</span>
            </button>
            <span className="baiten-bottom-pill__sep" aria-hidden="true">
              |
            </span>
            <span className="baiten-bottom-pill__label">
              <strong>{focusedBlock.article.title}</strong>
              <span>
                （{focusedPageNum === 1 ? "一面" : `${focusedPageNum}面`}）
              </span>
            </span>
            <span className="baiten-bottom-pill__sep" aria-hidden="true">
              |
            </span>
            <button
              className="baiten-bottom-pill__nav-text"
              disabled={!prevArticleEntry}
              onClick={() =>
                prevArticleEntry &&
                handleOpenArticle(prevArticleEntry.article.slug)
              }
              type="button"
            >
              <span>前の記事へ</span>
              <ChevronRight aria-hidden="true" size={15} />
            </button>
          </div>
        ) : (
          <div className="baiten-bottom-pill">
            <button
              aria-label="次の面へ"
              className="baiten-bottom-pill__arrow"
              disabled={!canGoNext}
              onClick={() => triggerTurn("next")}
              type="button"
            >
              <ChevronLeft aria-hidden="true" size={16} />
            </button>

            <span className="baiten-bottom-pill__label">
              <strong>{publication.config.title}</strong>
              <span>
                {turning || resolvedPreviewTurn !== undefined
                  ? `${rightSheet?.page ?? 1}–${leftSheet?.page ?? 2}面 → ${(rightSheet?.page ?? 1) + 2}–${(leftSheet?.page ?? 2) + 2}面`
                  : pageRangeLabel}
              </span>
              {magnifierOn ? (
                <span className="baiten-bottom-pill__hint">
                  ・クリックで記事拡大
                </span>
              ) : canGoNext && !turning && resolvedPreviewTurn === undefined ? (
                <span className="baiten-bottom-pill__hint">← 次の面へ</span>
              ) : null}
            </span>

            <button
              aria-label="前の面へ"
              className="baiten-bottom-pill__arrow"
              disabled={!canGoPrev}
              onClick={() => triggerTurn("prev")}
              type="button"
            >
              <ChevronRight aria-hidden="true" size={16} />
            </button>
          </div>
        )}
      </footer>

      <BackNumberDrawer
        activeEditionId={activeEdition?.id}
        editions={publication.editions}
        onClose={() => setBackNumbersOpen(false)}
        onOpenArchive={() => {
          if (onOpenArchive) {
            onOpenArchive();
          } else {
            window.location.href = `${assetBase}${publication.config.id}/archive/`;
          }
        }}
        onSelectEdition={(editionId) => {
          setSelectedEditionId(editionId);
          setSpreadIndex(0);
          setFocusedSlug(null);
          onSelectEdition?.(editionId);
        }}
        open={backNumbersOpen}
        publicationTitle={publication.config.title}
      />

      <SheetListDrawer
        activeSpreadIndex={safeSpreadIndex}
        onClose={() => setSheetListOpen(false)}
        onJumpToSpread={(idx) => {
          setFocusedSlug(null);
          setSpreadIndex(idx);
        }}
        onSelectArticle={handleOpenArticle}
        open={sheetListOpen}
        publicationTitle={publication.config.title}
        sheets={sheets}
      />

      <PaperSearchDialog
        articles={publication.allArticles}
        onClose={() => setSearchOpen(false)}
        onSelectArticle={handleOpenArticle}
        open={searchOpen}
        publicationTitle={publication.config.title}
      />

      <FigureLightbox onClose={() => setLightbox(null)} payload={lightbox} />
    </section>
  );
}

function BroadsheetSpreadContent({
  publication,
  activeEdition,
  leftSheet,
  rightSheet,
  assetBase,
  onSelectArticle,
  onFigureClick,
  onFigureKeyDown,
}: {
  readonly publication: ComposedPublication;
  readonly activeEdition: ComposedEdition | null;
  readonly leftSheet: ComposedSheet | null;
  readonly rightSheet: ComposedSheet | null;
  readonly assetBase: string;
  readonly onSelectArticle: (slug: string) => void;
  readonly onFigureClick: (
    event: MouseEvent<HTMLElement>,
    articleTitle: string
  ) => void;
  readonly onFigureKeyDown: (
    event: KeyboardEvent<HTMLElement>,
    articleTitle: string
  ) => void;
}): JSX.Element {
  return (
    <>
      <div
        aria-hidden="true"
        className="baiten-broadsheet__plate baiten-broadsheet__plate--desktop"
        style={{ backgroundImage: `url(${spreadPlateUrl})` }}
      />
      <div
        aria-hidden="true"
        className="baiten-broadsheet__plate baiten-broadsheet__plate--mobile"
        style={{ backgroundImage: `url(${mobileSheetPlateUrl})` }}
      />
      <div className="baiten-spread" dir="ltr">
        <div className="baiten-page baiten-page--left">
          {leftSheet ? (
            <SheetCanvas
              assetBase={assetBase}
              edition={activeEdition}
              onFigureClick={onFigureClick}
              onFigureKeyDown={onFigureKeyDown}
              onSelectArticle={onSelectArticle}
              publication={publication}
              sheet={leftSheet}
              side="left"
            />
          ) : (
            <div className="baiten-page__continuation">
              <p>
                {publication.config.title} —
                バックナンバーより過去号をご覧いただけます
              </p>
            </div>
          )}
        </div>
        <div className="baiten-page baiten-page--right">
          {rightSheet ? (
            <SheetCanvas
              assetBase={assetBase}
              edition={activeEdition}
              onFigureClick={onFigureClick}
              onFigureKeyDown={onFigureKeyDown}
              onSelectArticle={onSelectArticle}
              publication={publication}
              sheet={rightSheet}
              side="right"
            />
          ) : null}
        </div>
      </div>
    </>
  );
}

interface SheetCanvasProps {
  readonly publication: ComposedPublication;
  readonly edition: ComposedEdition | null;
  readonly sheet: ComposedSheet;
  readonly side: "right" | "left";
  readonly assetBase: string;
  readonly onSelectArticle: (slug: string) => void;
  readonly onFigureClick: (
    event: MouseEvent<HTMLElement>,
    articleTitle: string
  ) => void;
  readonly onFigureKeyDown: (
    event: KeyboardEvent<HTMLElement>,
    articleTitle: string
  ) => void;
}

function SheetCanvas({
  publication,
  edition,
  sheet,
  side,
  assetBase,
  onSelectArticle,
  onFigureClick,
  onFigureKeyDown,
}: SheetCanvasProps): JSX.Element {
  const { config } = publication;
  const isFrontPage = sheet.page === 1;
  const isSports = config.theme === "sports";
  const leadBlock =
    sheet.blocks.find((b) => b.role === "lead") ?? sheet.blocks[0];
  const columnBox = sheet.blocks.find((b) => b.role === "column-box");
  const otherBlocks = sheet.blocks.filter(
    (b) => b !== leadBlock && b !== columnBox
  );

  if (isFrontPage && leadBlock) {
    const joinedLead = joinCleanBody(
      leadBlock.article.summary,
      leadBlock.article.body
    );
    const tierTop = joinedLead.slice(0, 210);
    const tierMid = joinedLead.slice(120, 420) || joinedLead;
    const tierBottom = joinedLead.slice(300, 680) || joinedLead.slice(80);

    return (
      <div
        className={`baiten-sheet baiten-sheet--front baiten-sheet--${config.theme}`}
      >
        <div className="baiten-sheet__running-top" dir="ltr">
          <span className="baiten-sheet__running-title">{config.title}</span>
          <span className="baiten-sheet__folio">{sheet.page}</span>
        </div>

        <div className="baiten-front-layout">
          {/* 右端列：題字・日付帯・囲みコラム */}
          <div className="baiten-front-right-rail">
            <div className="baiten-masthead-group">
              <div
                className={`baiten-masthead-box baiten-masthead-box--${config.theme}`}
              >
                <span className="baiten-masthead-box__title">
                  {config.title}
                </span>
                {!isSports ? (
                  <span className="baiten-masthead-box__page">一面</span>
                ) : null}
              </div>
              <div className="baiten-date-strip">
                <span>
                  {formatJapaneseDate(
                    edition?.publishedAt ?? leadBlock.article.publishedAt
                  )}
                </span>
                <span>{edition?.label ?? "第142号"}</span>
              </div>
            </div>

            {columnBox ? (
              <article
                className="baiten-column-box"
                data-article-slug={columnBox.article.slug}
              >
                <button
                  className="baiten-column-box__btn"
                  onClick={() => onSelectArticle(columnBox.article.slug)}
                  type="button"
                >
                  <h3 className="baiten-column-box__title">
                    {columnBox.article.title}
                  </h3>
                  <p className="baiten-column-box__body">
                    {joinCleanBody(
                      columnBox.article.summary,
                      columnBox.article.body
                    )}
                  </p>
                </button>
              </article>
            ) : null}
          </div>

          {/* 中央〜左側：トップ大見出し＋写真／チャート＋高密度多段縦書き本文 */}
          <article
            className={`baiten-lead-story baiten-lead-story--${config.theme}`}
            data-article-slug={leadBlock.article.slug}
            data-col-span={leadBlock.colSpan}
            data-role={leadBlock.role}
            data-row-span={leadBlock.rowSpan}
          >
            <div className="baiten-lead-story__headlines">
              <button
                className="baiten-lead-story__trigger"
                onClick={() => onSelectArticle(leadBlock.article.slug)}
                type="button"
              >
                {leadBlock.article.kicker ? (
                  <span className="baiten-lead-kicker">
                    {leadBlock.article.kicker}
                  </span>
                ) : null}
                <h2 className="baiten-lead-headline">
                  {leadBlock.article.title}
                </h2>
                {leadBlock.article.subtitle ? (
                  <p className="baiten-lead-subhead">
                    {leadBlock.article.subtitle}
                  </p>
                ) : null}
              </button>
            </div>

            <div className="baiten-lead-story__content">
              {/* 上部段組（一般・経済紙は写真の上にも記事導入を流して本物の新聞密度を再現） */}
              {!isSports && config.theme !== "culture" ? (
                <button
                  className="baiten-lead-top-tier"
                  onClick={() => onSelectArticle(leadBlock.article.slug)}
                  type="button"
                >
                  <p>{tierTop}</p>
                </button>
              ) : null}

              {config.theme === "economic" ? (
                <figure
                  className="baiten-figure baiten-figure--image baiten-lead-chart-box"
                  data-figure-kind="image"
                >
                  <svg
                    aria-hidden="true"
                    className="baiten-econ-chart-svg"
                    viewBox="0 0 320 156"
                  >
                    <line
                      x1="34"
                      y1="128"
                      x2="304"
                      y2="128"
                      stroke="#222"
                      strokeWidth="1.2"
                    />
                    <line
                      x1="34"
                      y1="16"
                      x2="34"
                      y2="128"
                      stroke="#222"
                      strokeWidth="1.2"
                    />
                    <line
                      x1="34"
                      y1="98"
                      x2="304"
                      y2="98"
                      stroke="#8f897e"
                      strokeDasharray="3 3"
                      strokeWidth="0.7"
                    />
                    <line
                      x1="34"
                      y1="68"
                      x2="304"
                      y2="68"
                      stroke="#8f897e"
                      strokeDasharray="3 3"
                      strokeWidth="0.7"
                    />
                    <line
                      x1="34"
                      y1="38"
                      x2="304"
                      y2="38"
                      stroke="#8f897e"
                      strokeDasharray="3 3"
                      strokeWidth="0.7"
                    />
                    <polyline
                      fill="none"
                      points="46,112 92,98 138,94 184,74 230,52 290,22"
                      stroke="#1f4632"
                      strokeWidth="2.6"
                    />
                    <polyline
                      fill="none"
                      points="46,120 92,108 138,105 184,88 230,74 290,48"
                      stroke="#55514a"
                      strokeWidth="1.8"
                    />
                    <text x="10" y="131" fontSize="9" fill="#3a3834">
                      50
                    </text>
                    <text x="8" y="101" fontSize="9" fill="#3a3834">
                      100
                    </text>
                    <text x="8" y="71" fontSize="9" fill="#3a3834">
                      150
                    </text>
                    <text x="8" y="41" fontSize="9" fill="#3a3834">
                      200
                    </text>
                    <text x="42" y="144" fontSize="9" fill="#3a3834">
                      1月
                    </text>
                    <text x="90" y="144" fontSize="9" fill="#3a3834">
                      3月
                    </text>
                    <text x="138" y="144" fontSize="9" fill="#3a3834">
                      5月
                    </text>
                    <text x="186" y="144" fontSize="9" fill="#3a3834">
                      7月
                    </text>
                    <text x="234" y="144" fontSize="9" fill="#3a3834">
                      9月
                    </text>
                    <text x="278" y="144" fontSize="9" fill="#3a3834">
                      11月
                    </text>
                  </svg>
                  <figcaption>
                    主要企業の設計基盤投資指数（2026年1月〜11月推移）
                  </figcaption>
                </figure>
              ) : leadBlock.article.heroImage ? (
                <figure
                  className="baiten-figure baiten-figure--image baiten-lead-photo"
                  data-figure-kind="image"
                  onClick={(event) =>
                    onFigureClick(event, leadBlock.article.title)
                  }
                  onKeyDown={(event) =>
                    onFigureKeyDown(event, leadBlock.article.title)
                  }
                >
                  <img
                    alt={
                      leadBlock.article.heroCaption ?? leadBlock.article.title
                    }
                    decoding="async"
                    fetchPriority="high"
                    height={500}
                    src={`${assetBase}${config.id}/${leadBlock.article.heroImage}`}
                    width={800}
                  />
                  {leadBlock.article.heroCaption ? (
                    <figcaption>{leadBlock.article.heroCaption}</figcaption>
                  ) : null}
                </figure>
              ) : null}

              <button
                className="baiten-lead-tiers"
                onClick={() => onSelectArticle(leadBlock.article.slug)}
                title={`${leadBlock.article.title}の全文を拡大して読む`}
                type="button"
              >
                <div className="baiten-vertical-tier">
                  <p>{tierMid}</p>
                </div>
                {tierBottom.length > 24 ? (
                  <div className="baiten-vertical-tier baiten-vertical-tier--lower">
                    <p>{tierBottom}</p>
                  </div>
                ) : null}
              </button>
            </div>
          </article>
        </div>

        {otherBlocks.length > 0 ? (
          <div className="baiten-front-subrow">
            {otherBlocks.map((block) => (
              <article className="baiten-sub-story" key={block.article.slug}>
                <button
                  className="baiten-sub-story__btn"
                  onClick={() => onSelectArticle(block.article.slug)}
                  type="button"
                >
                  <h3>{block.article.title}</h3>
                  <p>
                    {joinCleanBody(block.article.summary, block.article.body)}
                  </p>
                </button>
              </article>
            ))}
          </div>
        ) : null}
      </div>
    );
  }

  // 2面以降の高密度多段縦書き面（新聞社テーマ別のグラフ・スコア表・統計表を同梱）
  return (
    <div
      className={`baiten-sheet baiten-sheet--inner baiten-sheet--${side} baiten-sheet--${config.theme}`}
    >
      <div className="baiten-sheet__running-top" dir="ltr">
        <span className="baiten-sheet__folio">{sheet.page}</span>
        <span className="baiten-sheet__running-cat">
          {config.title}　{config.category}
        </span>
        <span className="baiten-sheet__running-title">{config.title}</span>
      </div>

      <div className="baiten-inner-grid">
        {sheet.blocks.map((block, index) => {
          const denseText = joinCleanBody(
            block.article.summary,
            block.article.body
          );
          return (
            <article
              className={`baiten-inner-block${index === 0 ? " is-primary" : ""}`}
              data-article-slug={block.article.slug}
              data-col-span={block.colSpan}
              data-role={block.role}
              data-row-span={block.rowSpan}
              key={block.article.slug}
            >
              <button
                className="baiten-inner-block__btn"
                onClick={() => onSelectArticle(block.article.slug)}
                type="button"
              >
                <h2 className="baiten-inner-block__title">
                  {block.article.title}
                </h2>
                {block.article.subtitle ? (
                  <p className="baiten-inner-block__subtitle">
                    {block.article.subtitle}
                  </p>
                ) : null}
                <div className="baiten-inner-block__body">
                  <p>{denseText}</p>
                </div>

                {index === 0 && config.theme === "it-broadsheet" ? (
                  <div className="baiten-inner-visual" aria-hidden="true">
                    <svg aria-hidden="true" viewBox="0 0 230 104">
                      <line
                        x1="20"
                        y1="86"
                        x2="216"
                        y2="86"
                        stroke="#2a2926"
                        strokeWidth="1"
                      />
                      <line
                        x1="20"
                        y1="14"
                        x2="20"
                        y2="86"
                        stroke="#2a2926"
                        strokeWidth="1"
                      />
                      <rect
                        x="34"
                        y="54"
                        width="18"
                        height="32"
                        fill="#8b877e"
                      />
                      <rect
                        x="66"
                        y="42"
                        width="18"
                        height="44"
                        fill="#706d66"
                      />
                      <rect
                        x="98"
                        y="34"
                        width="18"
                        height="52"
                        fill="#595751"
                      />
                      <rect
                        x="130"
                        y="26"
                        width="18"
                        height="60"
                        fill="#464540"
                      />
                      <rect
                        x="162"
                        y="20"
                        width="18"
                        height="66"
                        fill="#2d2c29"
                      />
                      <polyline
                        fill="none"
                        points="43,48 75,38 107,30 139,24 171,18"
                        stroke="#1b1a18"
                        strokeWidth="1.8"
                      />
                    </svg>
                  </div>
                ) : null}

                {index === 0 && config.theme === "sports" ? (
                  <div
                    className="baiten-inner-scoreboard"
                    aria-hidden="true"
                    dir="ltr"
                  >
                    <div className="baiten-scoreboard-cap">
                      試合経過・スコア表
                    </div>
                    <table>
                      <thead>
                        <tr>
                          <th>チーム</th>
                          <th>1</th>
                          <th>2</th>
                          <th>3</th>
                          <th>7</th>
                          <th>9</th>
                          <th>計</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>東京</td>
                          <td>0</td>
                          <td>0</td>
                          <td>1</td>
                          <td>1</td>
                          <td>2</td>
                          <td>4</td>
                        </tr>
                        <tr>
                          <td>グリモア</td>
                          <td>2</td>
                          <td>0</td>
                          <td>0</td>
                          <td>0</td>
                          <td>3x</td>
                          <td>5</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ) : null}

                {index === 0 && config.theme === "economic" ? (
                  <div
                    className="baiten-inner-scoreboard"
                    aria-hidden="true"
                    dir="ltr"
                  >
                    <div className="baiten-scoreboard-cap">
                      設計基盤投資 指標一覧
                    </div>
                    <table>
                      <thead>
                        <tr>
                          <th>区分</th>
                          <th>指数</th>
                          <th>前年比</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td>静的生成</td>
                          <td>214.8</td>
                          <td>+18.4%</td>
                        </tr>
                        <tr>
                          <td>立体UI</td>
                          <td>189.2</td>
                          <td>+14.1%</td>
                        </tr>
                        <tr>
                          <td>検索性能</td>
                          <td>162.5</td>
                          <td>+9.6%</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function findBlockBySlug(
  sheets: readonly ComposedSheet[],
  allArticles: readonly Article[],
  slug: string | null
): PlacedBlock | null {
  if (!slug) return null;
  for (const sheet of sheets) {
    for (const block of sheet.blocks) {
      if (block.article.slug === slug) return block;
    }
  }
  const fallback = allArticles.find((article) => article.slug === slug);
  if (!fallback) return null;
  return {
    article: fallback,
    role: "standard",
    colSpan: 1,
    rowSpan: 1,
    imageSpan: fallback.heroImage ? 1 : 0,
  };
}

function joinCleanBody(summary: string, markdown: string): string {
  const clean = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\|.*$/gm, " ")
    .replace(/^#+\s*/gm, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/[*_`[\]()]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return `${summary} ${clean}`.trim();
}

function formatJapaneseDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`;
}
