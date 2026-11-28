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
  type CSSProperties,
  type JSX,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type TouchEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  Article,
  ArticleFigure,
  ComposedEdition,
  ComposedPublication,
  ComposedSheet,
  PlacedBlock,
  ReadingScene,
} from "../../domain/types";
import mobileSheetPlateUrl from "../../site/art/mobile-sheet-blank.webp";
import newsprintTileUrl from "../../site/art/newsprint-grain-tile.webp";
import spreadPlateUrl from "../../site/art/spread-newsprint-blank.webp";
import { BackNumberDrawer } from "./BackNumberDrawer";
import { FigureLightbox, type LightboxPayload } from "./FigureLightbox";
import { NewspaperTurn3D } from "./NewspaperTurn3D";
import { OpticalLoupe } from "./OpticalLoupe";
import { PaperSearchDialog, SheetListDrawer } from "./ReaderOverlays";
import { READING_SCENES } from "./scenes";

const ZOOM_STEPS = [130, 150, 180, 210, 260] as const;
const DESKTOP_LOGICAL_W = 1660;
const DESKTOP_LOGICAL_H = 1040;
const MOBILE_LOGICAL_W = 760;
const MOBILE_LOGICAL_H = 1060;
const LOGICAL_BODY_PX = 9.5;

interface LogicalRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface ParagraphUnit {
  readonly key: string;
  readonly kind: "heading" | "paragraph";
  readonly id?: string;
  readonly text: string;
}

interface TierGroup {
  readonly key: string;
  readonly units: readonly ParagraphUnit[];
}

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
 * - 固定論理紙面キャンバス（PC見開き 1660×1040 / スマホ単面 760×1060）を画面へ自動フィットし、
 *   どの画面サイズでも潰れない本物の新聞密度（1段14〜19文字・縦書き英数字正立）を維持する。
 * - 大型光学ルーペは 12.5〜16px の自然な本文サイズで広視野を拡大し、紙面を滑らせて読める。
 * - 記事クリック時の拡大は別レイアウトへ切り替えず、実紙面DOMへそのままカメラが寄る
 *   インプレイス拡大（ドラッグパン・ホイールパン・倍率調整・図版ライトボックス）で連続性を保つ。
 * - テーマ別のハードコード図表を持たず、`index.md` の段組み・画像スパンと Markdown 実データを組版する。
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
  const findEditionAndSpreadForSlug = useCallback(
    (slug: string | null): { editionId?: string; spread: number } => {
      if (!slug) return { spread: 0 };
      for (const edition of publication.editions) {
        const sheetIdx = edition.sheets.findIndex((sheet) =>
          sheet.blocks.some((block) => block.article.slug === slug)
        );
        if (sheetIdx >= 0) {
          return { editionId: edition.id, spread: Math.floor(sheetIdx / 2) };
        }
      }
      return { spread: 0 };
    },
    [publication.editions]
  );

  const [selectedEditionId, setSelectedEditionId] = useState<
    string | undefined
  >(() => {
    if (initialEditionId) return initialEditionId;
    if (initialArticleSlug) {
      return findEditionAndSpreadForSlug(initialArticleSlug).editionId;
    }
    return undefined;
  });

  const activeEdition: ComposedEdition | null = useMemo(() => {
    const targetId = selectedEditionId ?? initialEditionId;
    if (targetId) {
      const found = publication.editions.find((e) => e.id === targetId);
      if (found) return found;
    }
    return publication.latestEdition ?? publication.editions[0] ?? null;
  }, [publication, selectedEditionId, initialEditionId]);

  const sheets = activeEdition?.sheets ?? publication.sheets;

  // 初期記事がある場合はその記事を含む見開きを最初に開く
  const findSpreadIndexForSlug = useCallback(
    (slug: string | null): number => {
      if (!slug) return 0;
      const sheetIdx = sheets.findIndex((sheet) =>
        sheet.blocks.some((block) => block.article.slug === slug)
      );
      return sheetIdx >= 0 ? Math.floor(sheetIdx / 2) : 0;
    },
    [sheets]
  );

  const [spreadIndex, setSpreadIndex] = useState(
    () => findEditionAndSpreadForSlug(initialArticleSlug ?? null).spread
  );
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

  // ステージ実寸・モバイル判定
  const stageRef = useRef<HTMLElement | null>(null);
  const broadsheetRef = useRef<HTMLDivElement | null>(null);
  const [stageBox, setStageBox] = useState({ width: 1440, height: 860 });
  const [loupeLogical, setLoupeLogical] = useState({ lx: 1120, ly: 420 });
  const [focusRect, setFocusRect] = useState<LogicalRect | null>(null);
  const [panOffset, setPanOffset] = useState({ dx: 0, dy: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    baseDx: number;
    baseDy: number;
    moved: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef(false);
  const touchStartXRef = useRef<number | null>(null);

  const isMobile = stageBox.width < 768;
  const logicalW = isMobile ? MOBILE_LOGICAL_W : DESKTOP_LOGICAL_W;
  const logicalH = isMobile ? MOBILE_LOGICAL_H : DESKTOP_LOGICAL_H;

  useEffect(() => {
    const el = stageRef.current;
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
  }, []);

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

  // フォーカス対象ブロックの論理座標を実DOMから計測（CSS transform の影響を受けない offset 走査）
  useLayoutEffect(() => {
    if (!focusedSlug || safeSpreadIndex < 0) {
      setFocusRect(null);
      setPanOffset({ dx: 0, dy: 0 });
      return;
    }
    const root = broadsheetRef.current;
    if (!root) return;
    const selector = `[data-article-slug="${escapeAttrValue(focusedSlug)}"]`;
    const target = root.querySelector(selector) as HTMLElement | null;
    if (!target) {
      setFocusRect({
        x: logicalW * 0.45,
        y: 40,
        width: logicalW * 0.5,
        height: logicalH * 0.85,
      });
      setPanOffset({ dx: 0, dy: 0 });
      return;
    }
    const rect = measureLogicalOffsetRect(target, root);
    if (rect.width > 0 && rect.height > 0) {
      setFocusRect(rect);
    }
    setPanOffset({ dx: 0, dy: 0 });
  }, [focusedSlug, safeSpreadIndex, logicalW, logicalH]);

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

  // フォーカス拡大時のホイール2Dパン
  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || !focusedSlug) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setPanOffset((prev) => ({
        dx: prev.dx - event.deltaX,
        dy: prev.dy - event.deltaY,
      }));
    };
    stageEl.addEventListener("wheel", onWheel, { passive: false });
    return () => stageEl.removeEventListener("wheel", onWheel);
  }, [focusedSlug]);

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (focusedSlug) return;
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    if (focusedSlug) return;
    const startX = touchStartXRef.current;
    const endX = event.changedTouches[0]?.clientX ?? null;
    touchStartXRef.current = null;
    if (startX === null || endX === null) return;
    const dx = endX - startX;
    if (Math.abs(dx) < 48) return;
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

  // カメラフィット＆フォーカスズーム幾何計算
  const padX = isMobile ? 12 : 28;
  const padY = isMobile ? 8 : 14;
  const fitScale = Math.max(
    0.25,
    Math.min(
      (stageBox.width - padX) / logicalW,
      (stageBox.height - padY) / logicalH
    )
  );
  const overviewX = (stageBox.width - logicalW * fitScale) / 2;
  const overviewY = (stageBox.height - logicalH * fitScale) / 2;

  // インプレイス拡大倍率：画面サイズによらず本文が十分読みやすい倍率を確保
  const focusScale = isMobile
    ? Math.max(fitScale * (zoomPercent / 100), 1.32 * (zoomPercent / 180))
    : Math.max(fitScale * (zoomPercent / 100), 1.48 * (zoomPercent / 180));

  const camera = useMemo(() => {
    if (!focusedSlug || !focusRect) {
      return {
        scale: fitScale,
        x: overviewX,
        y: overviewY,
      };
    }

    const scaledW = focusRect.width * focusScale;
    const scaledH = focusRect.height * focusScale;
    const marginX = isMobile ? 16 : 44;
    const marginY = isMobile ? 16 : 26;

    // 縦書き記事は右上から読み始めるため、画面より大きいブロックは右上基準で収める
    const baseTx =
      scaledW <= stageBox.width - marginX * 2
        ? stageBox.width / 2 - (focusRect.x + focusRect.width / 2) * focusScale
        : stageBox.width -
          marginX -
          (focusRect.x + focusRect.width) * focusScale;

    const baseTy =
      scaledH <= stageBox.height - marginY * 2
        ? stageBox.height / 2 -
          (focusRect.y + focusRect.height / 2) * focusScale
        : marginY - focusRect.y * focusScale;

    const rawX = baseTx + panOffset.dx;
    const rawY = baseTy + panOffset.dy;

    // 紙面が画面外へ完全に逃げないよう安全域でクランプ
    const minX = stageBox.width - logicalW * focusScale - 64;
    const maxX = 64;
    const minY = stageBox.height - logicalH * focusScale - 64;
    const maxY = 64;

    return {
      scale: focusScale,
      x: Math.max(minX, Math.min(maxX, rawX)),
      y: Math.max(minY, Math.min(maxY, rawY)),
    };
  }, [
    focusedSlug,
    focusRect,
    fitScale,
    overviewX,
    overviewY,
    focusScale,
    stageBox.width,
    stageBox.height,
    isMobile,
    panOffset.dx,
    panOffset.dy,
    logicalW,
    logicalH,
  ]);

  // 大型ルーペの直径（2〜3回り大きい広視野レンズ）＆ 12.5〜16px 相当の最適本文倍率
  const loupeDiameter = Math.round(
    Math.max(440, Math.min(stageBox.height * 0.8, stageBox.width * 0.44, 680))
  );
  const targetLoupeBodyPx = Math.max(
    12.5,
    Math.min(16, 11.5 + (stageBox.width - 1024) * 0.005)
  );
  const loupeMagnifiedScale = targetLoupeBodyPx / LOGICAL_BODY_PX;

  const loupeScreenX = overviewX + loupeLogical.lx * fitScale;
  const loupeScreenY = overviewY + loupeLogical.ly * fitScale;

  const handleOpenArticle = useCallback(
    (slug: string) => {
      if (suppressNextClickRef.current) {
        suppressNextClickRef.current = false;
        return;
      }
      const inCurrent = sheets.some((sheet) =>
        sheet.blocks.some((block) => block.article.slug === slug)
      );
      if (inCurrent) {
        setSpreadIndex(findSpreadIndexForSlug(slug));
      } else {
        const located = findEditionAndSpreadForSlug(slug);
        if (located.editionId) {
          setSelectedEditionId(located.editionId);
        }
        setSpreadIndex(located.spread);
      }
      setMagnifierOn(false);
      setTocOpen(false);
      setFocusedSlug(slug);
      onSelectArticle?.(slug);
    },
    [
      sheets,
      findSpreadIndexForSlug,
      findEditionAndSpreadForSlug,
      onSelectArticle,
    ]
  );

  const handleStagePointerMove = (event: PointerEvent<HTMLElement>) => {
    if (magnifierOn && !focusedSlug && stageRef.current) {
      const rect = stageRef.current.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const lx = Math.max(0, Math.min(logicalW, (sx - overviewX) / fitScale));
      const ly = Math.max(0, Math.min(logicalH, (sy - overviewY) / fitScale));
      setLoupeLogical({ lx, ly });
      return;
    }

    const drag = dragStateRef.current;
    if (drag && drag.pointerId === event.pointerId && focusedSlug) {
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (Math.hypot(dx, dy) > 6) {
        drag.moved = true;
      }
      if (drag.moved) {
        setPanOffset({
          dx: drag.baseDx + dx,
          dy: drag.baseDy + dy,
        });
      }
    }
  };

  const handleStagePointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!focusedSlug || event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, a, .baiten-toc-popover")) return;
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseDx: panOffset.dx,
      baseDy: panOffset.dy,
      moved: false,
    };
    setIsDragging(true);
  };

  const handleStagePointerUp = (event: PointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
    }
    dragStateRef.current = null;
    setIsDragging(false);
  };

  const handleLoupeActivate = (clientX: number, clientY: number) => {
    if (
      clientX > 0 &&
      clientY > 0 &&
      typeof document.elementsFromPoint === "function"
    ) {
      const elements = document.elementsFromPoint(clientX, clientY);
      for (const el of elements) {
        const fig = (el as HTMLElement).closest?.(
          ".baiten-figure"
        ) as HTMLElement | null;
        if (fig) {
          const blockEl = fig.closest("[data-article-slug]");
          const slug = blockEl?.getAttribute("data-article-slug") ?? null;
          const found = findBlockBySlug(sheets, publication.allArticles, slug);
          openFigureFromElement(
            fig,
            found?.article.title ?? publication.config.title
          );
          return;
        }
        const hit = (el as HTMLElement).closest?.("[data-article-slug]");
        const slug = hit?.getAttribute("data-article-slug");
        if (slug) {
          handleOpenArticle(slug);
          return;
        }
      }
    }
    const fallbackSlug =
      rightSheet?.blocks[0]?.article.slug ??
      leftSheet?.blocks[0]?.article.slug ??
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
    if (suppressNextClickRef.current) return;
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

  // 目次ポップオーバー（フォーカス記事の見出しへジャンプ）
  const focusedHeadings = useMemo(() => {
    const article = focusedBlock?.article;
    if (!article) return [];
    if (article.headings && article.headings.length > 0) {
      return article.headings;
    }
    return [];
  }, [focusedBlock]);

  const handleJumpHeading = (headingId: string) => {
    const root = broadsheetRef.current;
    if (root && focusedSlug) {
      const headingEl = root.querySelector(
        `[data-article-slug="${escapeAttrValue(focusedSlug)}"] [data-heading-id="${escapeAttrValue(headingId)}"]`
      ) as HTMLElement | null;
      if (headingEl && focusRect) {
        const hRect = measureLogicalOffsetRect(headingEl, root);
        const targetDx =
          (focusRect.x + focusRect.width / 2 - (hRect.x + hRect.width / 2)) *
          focusScale;
        const targetDy = (focusRect.y + 80 - hRect.y) * focusScale;
        setPanOffset({ dx: targetDx, dy: targetDy });
      }
    }
    setTocOpen(false);
  };

  const spreadContent = (
    <BroadsheetSpreadContent
      activeEdition={activeEdition}
      assetBase={assetBase}
      focusedSlug={focusedSlug}
      leftSheet={leftSheet}
      onFigureClick={handleFigureClick}
      onFigureKeyDown={handleFigureKeyDown}
      onSelectArticle={handleOpenArticle}
      publication={publication}
      rightSheet={rightSheet}
    />
  );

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

      {/* 単一読書モードのクリーンなトップバー */}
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

      <main
        className={`baiten-stage${focusedBlock ? " is-focused" : ""}${isDragging ? " is-dragging" : ""}`}
        data-entry-animation={entryZoomAnimation}
        data-mode={
          focusedBlock
            ? "article-focus"
            : magnifierOn
              ? "magnifier"
              : "overview"
        }
        data-zoom={focusedBlock ? zoomPercent : 100}
        onPointerCancel={handleStagePointerUp}
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        ref={stageRef}
      >
        {/* 単一の論理紙面カメラリグ：全体表示・虫眼鏡・記事拡大すべて同一DOMレイアウトを維持 */}
        <div
          className={`baiten-camera-rig${isDragging ? " is-dragging" : ""}`}
          style={{
            transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.scale})`,
          }}
        >
          <div
            className={`baiten-broadsheet baiten-broadsheet--${publication.config.theme} baiten-broadsheet--scene-${sceneKey}${magnifierOn ? " is-magnifier-active" : ""}${focusedBlock ? " is-article-focused" : ""}`}
            onTouchEnd={handleTouchEnd}
            onTouchStart={handleTouchStart}
            ref={broadsheetRef}
            style={{
              width: `${logicalW}px`,
              height: `${logicalH}px`,
            }}
          >
            {spreadContent}

            {/* 紙端クリックめくりゾーン（右開き：左端クリック＝次面へ、右端クリック＝前面へ） */}
            {canGoNext && !magnifierOn && !focusedBlock ? (
              <button
                aria-label="左端をクリックして次の面へめくる"
                className="baiten-edge-turn baiten-edge-turn--left"
                onClick={() => triggerTurn("next")}
                type="button"
              />
            ) : null}
            {canGoPrev && !magnifierOn && !focusedBlock ? (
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
          </div>
        </div>

        {/* 大型光学虫眼鏡（2〜3回り大型の広視野レンズ × 12.5〜16px の自然な本文サイズ） */}
        {magnifierOn && !focusedBlock && !isMobile ? (
          <OpticalLoupe
            diameter={loupeDiameter}
            logicalHeight={logicalH}
            logicalWidth={logicalW}
            logicalX={loupeLogical.lx}
            logicalY={loupeLogical.ly}
            magnifiedScale={loupeMagnifiedScale}
            onActivate={handleLoupeActivate}
            screenX={loupeScreenX}
            screenY={loupeScreenY}
          >
            <div
              className={`baiten-broadsheet baiten-broadsheet--${publication.config.theme} baiten-broadsheet--scene-${sceneKey}`}
              style={{
                width: `${logicalW}px`,
                height: `${logicalH}px`,
              }}
            >
              {spreadContent}
            </div>
          </OpticalLoupe>
        ) : null}

        {/* 目次ジャンプポップオーバー */}
        {focusedBlock && tocOpen ? (
          <nav
            aria-label="記事の目次"
            className="baiten-toc-popover"
            dir="ltr"
            style={{ backgroundImage: `url(${newsprintTileUrl})` }}
          >
            <div className="baiten-toc-popover__head">
              <span>この記事の目次</span>
              <button
                aria-label="目次を閉じる"
                className="baiten-toc-popover__close"
                onClick={() => setTocOpen(false)}
                type="button"
              >
                ×
              </button>
            </div>
            {focusedHeadings.length === 0 ? (
              <p className="baiten-toc-popover__empty">見出しはありません</p>
            ) : (
              <ol className="baiten-toc-popover__list">
                {focusedHeadings.map((h) => (
                  <li
                    className={`baiten-toc-popover__item is-lv-${h.level}`}
                    key={h.id}
                  >
                    <button
                      onClick={() => handleJumpHeading(h.id)}
                      type="button"
                    >
                      {h.text}
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </nav>
        ) : null}
      </main>

      {/* ボトムナビゲーション */}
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
                （{focusedPageNum === 1 ? "一面" : `${focusedPageNum}面`}
                ・ドラッグで移動）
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
                  ・動かして読む／クリックで固定拡大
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
  focusedSlug,
  assetBase,
  onSelectArticle,
  onFigureClick,
  onFigureKeyDown,
}: {
  readonly publication: ComposedPublication;
  readonly activeEdition: ComposedEdition | null;
  readonly leftSheet: ComposedSheet | null;
  readonly rightSheet: ComposedSheet | null;
  readonly focusedSlug: string | null;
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
              focusedSlug={focusedSlug}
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
              focusedSlug={focusedSlug}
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
  readonly focusedSlug: string | null;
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
  focusedSlug,
  assetBase,
  onSelectArticle,
  onFigureClick,
  onFigureKeyDown,
}: SheetCanvasProps): JSX.Element {
  const { config } = publication;
  const isFrontPage =
    sheet.page === 1 &&
    sheet.template !== "standard-grid" &&
    sheet.template !== "multi-column";
  const isSports = config.theme === "sports";
  const leadBlock =
    sheet.blocks.find((b) => b.role === "lead") ?? sheet.blocks[0];
  const columnBox = sheet.blocks.find((b) => b.role === "column-box");
  const otherBlocks = sheet.blocks.filter(
    (b) => b !== leadBlock && b !== columnBox
  );

  if (isFrontPage && leadBlock) {
    const units = extractArticleUnits(leadBlock.article);
    const hasTopIntro =
      !isSports &&
      config.theme !== "culture" &&
      leadBlock.imageSpan < 3 &&
      units.length >= 2;
    const tierCount = leadBlock.tiers ?? (hasTopIntro ? 3 : 2);
    const splitTiers = splitUnitsIntoTiers(
      units,
      tierCount,
      leadBlock.article.slug
    );
    const topUnits = hasTopIntro ? (splitTiers[0]?.units ?? []) : [];
    const lowerTiers = hasTopIntro ? splitTiers.slice(1) : splitTiers;
    const inlineFigures = selectSheetFigures(leadBlock.article, 1);
    const isFocused = focusedSlug === leadBlock.article.slug;
    const isDimmed = Boolean(focusedSlug && !isFocused);
    const colBoxFocused = columnBox
      ? focusedSlug === columnBox.article.slug
      : false;
    const colBoxDimmed = Boolean(focusedSlug && !colBoxFocused);

    return (
      <div
        className={`baiten-sheet baiten-sheet--front baiten-sheet--${config.theme}`}
        data-template={sheet.template}
      >
        <div className="baiten-sheet__running-top" dir="ltr">
          <span className="baiten-sheet__running-title">{config.title}</span>
          <span className="baiten-sheet__running-cat">
            {`${formatJapaneseDate(edition?.publishedAt ?? leadBlock.article.publishedAt)}　${edition?.label ?? "最新号"}`}
          </span>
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
                  <span className="baiten-masthead-box__page">
                    {edition?.kind === "extra"
                      ? "号外"
                      : edition?.kind === "special"
                        ? "特集"
                        : "一面"}
                  </span>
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
                className={`baiten-column-box${colBoxFocused ? " is-focused-block" : ""}${colBoxDimmed ? " is-dimmed-block" : ""}`}
                data-article-slug={columnBox.article.slug}
                data-role={columnBox.role}
              >
                <button
                  aria-label={columnBox.article.title}
                  className="baiten-column-box__btn"
                  onClick={() => onSelectArticle(columnBox.article.slug)}
                  type="button"
                >
                  <h3 className="baiten-column-box__title">
                    {columnBox.article.title}
                  </h3>
                  <div className="baiten-column-box__body">
                    {extractArticleUnits(columnBox.article).map((unit) => (
                      <p key={unit.key}>{unit.text}</p>
                    ))}
                  </div>
                </button>
              </article>
            ) : null}
          </div>

          {/* 中央〜左側：トップ大見出し＋実記事写真／図表＋高密度多段縦書き本文 */}
          <article
            className={`baiten-lead-story baiten-lead-story--${config.theme} baiten-lead-story--img-${Math.min(3, Math.max(0, leadBlock.imageSpan))}${leadBlock.headlineOrientation === "horizontal" ? " is-horizontal-head" : ""}${isFocused ? " is-focused-block" : ""}${isDimmed ? " is-dimmed-block" : ""}`}
            data-article-slug={leadBlock.article.slug}
            data-col-span={leadBlock.colSpan}
            data-image-span={leadBlock.imageSpan}
            data-role={leadBlock.role}
            data-row-span={leadBlock.rowSpan}
          >
            <div className="baiten-lead-story__headlines">
              <button
                aria-label={leadBlock.article.title}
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
              {topUnits.length > 0 ? (
                <button
                  className="baiten-lead-top-tier"
                  onClick={() => onSelectArticle(leadBlock.article.slug)}
                  type="button"
                >
                  <TierContent units={topUnits} />
                </button>
              ) : null}

              {leadBlock.article.heroImage ? (
                <figure
                  className={`baiten-figure baiten-figure--image baiten-lead-photo baiten-lead-photo--span-${Math.min(3, Math.max(1, leadBlock.imageSpan || 2))}`}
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

              <div className="baiten-lead-body-area">
                {inlineFigures.length > 0 ? (
                  <div
                    className="baiten-sheet-figures baiten-sheet-figures--lead"
                    dir="ltr"
                  >
                    {inlineFigures.map((fig) => (
                      <EmbeddedSheetFigure
                        articleTitle={leadBlock.article.title}
                        assetPrefix={`${assetBase}${config.id}/`}
                        figure={fig}
                        key={fig.id}
                        onFigureClick={onFigureClick}
                        onFigureKeyDown={onFigureKeyDown}
                      />
                    ))}
                  </div>
                ) : null}

                <button
                  className="baiten-lead-tiers"
                  onClick={() => onSelectArticle(leadBlock.article.slug)}
                  title={`${leadBlock.article.title}を拡大して読む`}
                  type="button"
                >
                  {lowerTiers.map((tier, tierIdx) => (
                    <div
                      className={`baiten-vertical-tier${tierIdx === lowerTiers.length - 1 ? " baiten-vertical-tier--lower" : ""}`}
                      key={tier.key}
                    >
                      <TierContent units={tier.units} />
                    </div>
                  ))}
                </button>
              </div>
            </div>
          </article>
        </div>

        {otherBlocks.length > 0 ? (
          <div className="baiten-front-subrow">
            {otherBlocks.map((block) => {
              const subFocused = focusedSlug === block.article.slug;
              const subDimmed = Boolean(focusedSlug && !subFocused);
              const subUnits = extractArticleUnits(block.article);
              return (
                <article
                  className={`baiten-sub-story${subFocused ? " is-focused-block" : ""}${subDimmed ? " is-dimmed-block" : ""}`}
                  data-article-slug={block.article.slug}
                  data-col-span={block.colSpan}
                  data-role={block.role}
                  data-row-span={block.rowSpan}
                  key={block.article.slug}
                >
                  <button
                    aria-label={block.article.title}
                    className="baiten-sub-story__btn"
                    onClick={() => onSelectArticle(block.article.slug)}
                    type="button"
                  >
                    <h3>{block.article.title}</h3>
                    <div className="baiten-sub-story__body">
                      <TierContent units={subUnits} />
                    </div>
                  </button>
                </article>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  }

  // 2面以降・カスタムグリッド面：index.md の columns / span / imageSpan / template / headlineOrientation を忠実に反映
  const sheetCols =
    sheet.columns ?? (sheet.template === "multi-column" ? 3 : 2);
  const gridStyle = {
    "--sheet-cols": sheetCols,
  } as CSSProperties;

  return (
    <div
      className={`baiten-sheet baiten-sheet--inner baiten-sheet--${side} baiten-sheet--${config.theme} baiten-sheet--tpl-${sheet.template}`}
      data-columns={sheetCols}
      data-template={sheet.template}
    >
      <div className="baiten-sheet__running-top" dir="ltr">
        <span className="baiten-sheet__folio">{sheet.page}</span>
        <span className="baiten-sheet__running-cat">
          {config.title}　{config.category}
        </span>
        <span className="baiten-sheet__running-title">
          {edition?.label ?? config.title}
        </span>
      </div>

      <div className="baiten-inner-grid" style={gridStyle}>
        {sheet.blocks.map((block) => {
          const colSpan = Math.max(1, Math.min(sheetCols, block.colSpan));
          const rowSpan = Math.max(1, Math.min(3, block.rowSpan));
          const isHorizontalHead = block.headlineOrientation === "horizontal";
          const isFocused = focusedSlug === block.article.slug;
          const isDimmed = Boolean(focusedSlug && !isFocused);
          const units = extractArticleUnits(block.article);
          const desiredTiers =
            block.tiers ?? (rowSpan >= 2 || colSpan >= 2 ? 2 : 1);
          const tiers = splitUnitsIntoTiers(
            units,
            desiredTiers,
            block.article.slug
          );
          const maxFigures = colSpan >= 2 || rowSpan >= 2 ? 2 : 1;
          const figures = selectSheetFigures(block.article, maxFigures);

          return (
            <article
              className={`baiten-inner-block baiten-inner-block--${block.role}${colSpan >= 2 ? " is-wide" : ""}${rowSpan >= 2 ? " is-tall" : ""}${isHorizontalHead ? " is-horizontal-head" : ""}${isFocused ? " is-focused-block" : ""}${isDimmed ? " is-dimmed-block" : ""}`}
              data-article-slug={block.article.slug}
              data-col-span={colSpan}
              data-image-span={block.imageSpan}
              data-role={block.role}
              data-row-span={rowSpan}
              key={block.article.slug}
              style={{
                gridColumn: `span ${colSpan}`,
                gridRow: `span ${rowSpan}`,
              }}
            >
              {/* 見出しボタン（ネストbuttonを避けるため図版とは分離） */}
              <button
                aria-label={block.article.title}
                className="baiten-inner-block__head"
                onClick={() => onSelectArticle(block.article.slug)}
                type="button"
              >
                {block.article.kicker ? (
                  <span className="baiten-inner-block__kicker">
                    {block.article.kicker}
                  </span>
                ) : null}
                <h2 className="baiten-inner-block__title">
                  {block.article.title}
                </h2>
                {block.article.subtitle ? (
                  <p className="baiten-inner-block__subtitle">
                    {block.article.subtitle}
                  </p>
                ) : null}
              </button>

              {/* 記事のコンテンツ領域（実写真・Markdown図表・多段縦書き本文） */}
              <div className="baiten-inner-block__content">
                {block.article.heroImage ? (
                  <figure
                    className={`baiten-figure baiten-figure--image baiten-inner-photo baiten-inner-photo--span-${Math.min(3, Math.max(1, block.imageSpan || 1))}`}
                    data-figure-kind="image"
                    onClick={(event) =>
                      onFigureClick(event, block.article.title)
                    }
                    onKeyDown={(event) =>
                      onFigureKeyDown(event, block.article.title)
                    }
                  >
                    <img
                      alt={block.article.heroCaption ?? block.article.title}
                      decoding="async"
                      height={420}
                      src={`${assetBase}${config.id}/${block.article.heroImage}`}
                      width={640}
                    />
                    {block.article.heroCaption ? (
                      <figcaption>{block.article.heroCaption}</figcaption>
                    ) : null}
                  </figure>
                ) : null}

                {figures.length > 0 ? (
                  <div className="baiten-sheet-figures" dir="ltr">
                    {figures.map((fig) => (
                      <EmbeddedSheetFigure
                        articleTitle={block.article.title}
                        assetPrefix={`${assetBase}${config.id}/`}
                        figure={fig}
                        key={fig.id}
                        onFigureClick={onFigureClick}
                        onFigureKeyDown={onFigureKeyDown}
                      />
                    ))}
                  </div>
                ) : null}

                <button
                  className="baiten-inner-tiers"
                  onClick={() => onSelectArticle(block.article.slug)}
                  title={`${block.article.title}を拡大して読む`}
                  type="button"
                >
                  {tiers.map((tier, tierIdx) => (
                    <div
                      className={`baiten-inner-tier${tierIdx === tiers.length - 1 ? " is-last" : ""}`}
                      key={tier.key}
                    >
                      <TierContent units={tier.units} />
                    </div>
                  ))}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

function TierContent({
  units,
}: {
  readonly units: readonly ParagraphUnit[];
}): JSX.Element {
  return (
    <>
      {units.map((unit) =>
        unit.kind === "heading" ? (
          <h4
            className="baiten-inline-subhead"
            data-heading-id={unit.id}
            key={unit.key}
          >
            {unit.text}
          </h4>
        ) : (
          <p key={unit.key}>{unit.text}</p>
        )
      )}
    </>
  );
}

function EmbeddedSheetFigure({
  figure,
  assetPrefix,
  articleTitle,
  onFigureClick,
  onFigureKeyDown,
}: {
  readonly figure: ArticleFigure;
  readonly assetPrefix: string;
  readonly articleTitle: string;
  readonly onFigureClick: (
    event: MouseEvent<HTMLElement>,
    articleTitle: string
  ) => void;
  readonly onFigureKeyDown: (
    event: KeyboardEvent<HTMLElement>,
    articleTitle: string
  ) => void;
}): JSX.Element {
  const html = rewriteFigureImgs(figure.html, assetPrefix);
  return (
    <button
      aria-label={`${articleTitle}の図表を拡大`}
      className={`baiten-embedded-fig baiten-embedded-fig--${figure.kind}`}
      // biome-ignore lint/security/noDangerouslySetInnerHtml: サニタイズ済みMarkdown図表HTMLを表示
      dangerouslySetInnerHTML={{ __html: html }}
      onClick={(event) => onFigureClick(event, articleTitle)}
      onKeyDown={(event) => onFigureKeyDown(event, articleTitle)}
      type="button"
    />
  );
}

function selectSheetFigures(
  article: Article,
  maxCount: number
): ArticleFigure[] {
  const all = article.figures ?? [];
  if (all.length === 0) return [];
  // heroImage と同一パスの重複画像だけは除外し、表・2枚目以降の写真・コード・Mermaidを優先表示
  const filtered = all.filter(
    (fig) => !(fig.kind === "image" && fig.src && fig.src === article.heroImage)
  );
  return filtered.slice(0, maxCount);
}

function extractArticleUnits(article: Article): ParagraphUnit[] {
  const units: ParagraphUnit[] = [];
  const raw = article.body.replace(/\r\n/g, "\n");
  // コードブロック・表・単独画像行は図表ボックスで表示するため本文段落から除外
  const withoutCode = raw.replace(/```[\s\S]*?```/g, "\n\n");
  const lines = withoutCode.split("\n");
  let headingIdx = 0;
  let unitSeq = 0;
  let buffer: string[] = [];

  const flushParagraph = () => {
    const text = buffer
      .join("")
      .replace(/[*_`[\]()]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (text.length > 0) {
      unitSeq += 1;
      units.push({
        key: `${article.slug}-p-${unitSeq}`,
        kind: "paragraph",
        text,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }
    if (trimmed.startsWith("|") || /^!\[[^\]]*\]\([^)]*\)$/.test(trimmed)) {
      flushParagraph();
      continue;
    }
    const hMatch = trimmed.match(/^(#{2,3})\s+(.+)$/);
    if (hMatch?.[2]) {
      flushParagraph();
      headingIdx += 1;
      unitSeq += 1;
      const heading = article.headings?.[headingIdx - 1];
      units.push({
        key: `${article.slug}-h-${unitSeq}`,
        kind: "heading",
        id: heading?.id ?? `sec-${headingIdx}`,
        text: hMatch[2].replace(/[*_`]/g, "").trim(),
      });
      continue;
    }
    if (trimmed.startsWith("# ")) {
      continue;
    }
    buffer.push(trimmed);
  }
  flushParagraph();

  if (units.length === 0 && article.summary.trim()) {
    units.push({
      key: `${article.slug}-summary`,
      kind: "paragraph",
      text: article.summary.trim(),
    });
  }
  return units;
}

function splitUnitsIntoTiers(
  units: readonly ParagraphUnit[],
  tierCount: number,
  slug: string
): TierGroup[] {
  if (tierCount <= 1 || units.length === 0) {
    return [{ key: `${slug}-tier-single`, units: Array.from(units) }];
  }

  // 段落数が少ない場合でも長い段落を文単位で分割して全段をバランスよく満たす
  const expanded: ParagraphUnit[] = [];
  for (const unit of units) {
    if (unit.kind === "heading" || unit.text.length < 130) {
      expanded.push(unit);
    } else {
      const sentences = unit.text
        .split(/(?<=。)/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (sentences.length >= 2) {
        const half = Math.ceil(sentences.length / 2);
        expanded.push({
          key: `${unit.key}-a`,
          kind: "paragraph",
          text: sentences.slice(0, half).join(""),
        });
        expanded.push({
          key: `${unit.key}-b`,
          kind: "paragraph",
          text: sentences.slice(half).join(""),
        });
      } else {
        expanded.push(unit);
      }
    }
  }

  const totalChars = expanded.reduce((sum, u) => sum + u.text.length, 0);
  const targetPerTier = Math.max(40, Math.ceil(totalChars / tierCount));
  const result: TierGroup[] = [];
  let current: ParagraphUnit[] = [];
  let currentChars = 0;

  for (let i = 0; i < expanded.length; i++) {
    const unit = expanded[i];
    if (!unit) continue;
    const remainingTiers = tierCount - result.length - 1;
    const remainingUnits = expanded.length - i;

    if (
      remainingTiers > 0 &&
      current.length > 0 &&
      (currentChars >= targetPerTier || remainingUnits <= remainingTiers)
    ) {
      result.push({
        key: `${slug}-tier-${current[0]?.key ?? result.length}`,
        units: current,
      });
      current = [];
      currentChars = 0;
    }
    current.push(unit);
    currentChars += unit.text.length;
  }

  if (current.length > 0) {
    result.push({
      key: `${slug}-tier-${current[0]?.key ?? result.length}`,
      units: current,
    });
  }
  return result;
}

function measureLogicalOffsetRect(
  el: HTMLElement,
  ancestor: HTMLElement
): LogicalRect {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== ancestor) {
    x += node.offsetLeft;
    y += node.offsetTop;
    node = node.offsetParent as HTMLElement | null;
  }
  return {
    x,
    y,
    width: el.offsetWidth,
    height: el.offsetHeight,
  };
}

function escapeAttrValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function rewriteFigureImgs(html: string, basePrefix: string): string {
  return html.replace(
    /(<img\s+[^>]*src=")(?!https?:\/\/|data:|\/)([^"]+)(")/gi,
    (_m, before: string, src: string, after: string) =>
      `${before}${basePrefix}${src.replace(/^\.\//, "")}${after}`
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

function formatJapaneseDate(iso: string): string {
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[0]}年${Number(parts[1])}月${Number(parts[2])}日`;
}
