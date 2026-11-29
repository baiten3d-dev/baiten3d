import {
  ChevronLeft,
  ChevronRight,
  List,
  Minus,
  Newspaper,
  Plus,
  Scissors,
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
import { NewspaperClippingModal } from "./NewspaperClippingModal";
import { NewspaperTurn3D } from "./NewspaperTurn3D";
import { OpticalLoupe } from "./OpticalLoupe";
import { PaperSearchDialog, SheetListDrawer } from "./ReaderOverlays";
import { READING_SCENES } from "./scenes";

const ZOOM_STEPS = [115, 130, 150, 180, 210] as const;
const DEFAULT_ZOOM_STEP_IDX = 1; // 既定 130%
const DESKTOP_LOGICAL_W = 1660;
const DESKTOP_LOGICAL_H = 1040;
const MOBILE_LOGICAL_W = 760;
const MOBILE_LOGICAL_H = 1060;
const LOGICAL_BODY_PX = 8.4;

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
 * - 固定論理紙面キャンバス（PC見開き 1660×1040 / スマホ単面 760×1060）と
 *   6列×6段ブロック割付エンジンにより、一般紙・スポーツ紙・経済紙・カルチャー紙の
 *   本格的な新聞レイアウト（写真重ね縦書き袋文字帯・囲み枠・段罫・はみ出しゼロ）を実現。
 * - 大型光学ルーペは 12.5〜16px 相当の広視野で紙面を滑らせて流し読みでき、
 *   インプレイス拡大は既定 130% で同一レイアウトのままカメラが寄る。
 * - ブロックに収まりきらない長文・全図表は「新聞切り抜き」モーダルで全文熟読できる。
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
  const findEditionAndSheetForSlug = useCallback(
    (slug: string | null): { editionId?: string; sheetIndex: number } => {
      if (!slug) return { sheetIndex: 0 };
      for (const edition of publication.editions) {
        const sheetIdx = edition.sheets.findIndex((sheet) =>
          sheet.blocks.some((block) => block.article.slug === slug)
        );
        if (sheetIdx >= 0) {
          return { editionId: edition.id, sheetIndex: sheetIdx };
        }
      }
      return { sheetIndex: 0 };
    },
    [publication.editions]
  );

  const [selectedEditionId, setSelectedEditionId] = useState<
    string | undefined
  >(() => {
    if (initialEditionId) return initialEditionId;
    if (initialArticleSlug) {
      return findEditionAndSheetForSlug(initialArticleSlug).editionId;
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

  const findSheetIndexForSlug = useCallback(
    (slug: string | null): number => {
      if (!slug) return 0;
      const sheetIdx = sheets.findIndex((sheet) =>
        sheet.blocks.some((block) => block.article.slug === slug)
      );
      return Math.max(0, sheetIdx);
    },
    [sheets]
  );

  const [sheetCursor, setSheetCursor] = useState(
    () => findEditionAndSheetForSlug(initialArticleSlug ?? null).sheetIndex
  );
  const [focusedSlug, setFocusedSlug] = useState<string | null>(
    initialArticleSlug ?? null
  );
  const [clippingArticle, setClippingArticle] = useState<Article | null>(null);
  const [magnifierOn, setMagnifierOn] = useState(false);
  const [zoomStepIdx, setZoomStepIdx] = useState(DEFAULT_ZOOM_STEP_IDX); // 既定 130%
  const [tocOpen, setTocOpen] = useState(false);
  const [backNumbersOpen, setBackNumbersOpen] = useState(false);
  const [sheetListOpen, setSheetListOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [turning, setTurning] = useState<{
    readonly direction: "next" | "prev";
    readonly targetCursor: number;
  } | null>(null);
  const [lightbox, setLightbox] = useState<LightboxPayload | null>(null);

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

  // Escape キーで段階的に閉じる（目次 → ライトボックス → 新聞切り抜き → 記事拡大 → 虫眼鏡）
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (tocOpen) {
        setTocOpen(false);
      } else if (lightbox) {
        setLightbox(null);
      } else if (clippingArticle) {
        setClippingArticle(null);
      } else if (focusedSlug) {
        setFocusedSlug(null);
      } else if (magnifierOn) {
        setMagnifierOn(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [tocOpen, lightbox, clippingArticle, focusedSlug, magnifierOn]);

  const totalSheets = Math.max(1, sheets.length);
  const safeCursor = Math.max(0, Math.min(sheetCursor, totalSheets - 1));
  const alignedSpreadCursor = Math.floor(safeCursor / 2) * 2;
  const activeSpreadIndex = Math.floor(safeCursor / 2);

  // PC は見開き2面（右＝奇数面、左＝偶数面）、モバイルは単面1ページ送り（1→2→3→4面）
  const rightSheet = isMobile
    ? (sheets[safeCursor] ?? null)
    : (sheets[alignedSpreadCursor] ?? null);
  const leftSheet = isMobile ? null : (sheets[alignedSpreadCursor + 1] ?? null);

  const focusedBlock = useMemo(
    () => findBlockBySlug(sheets, publication.allArticles, focusedSlug),
    [sheets, publication.allArticles, focusedSlug]
  );

  useLayoutEffect(() => {
    if (!focusedSlug || safeCursor < 0) {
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
        x: isMobile ? 36 : logicalW * 0.45,
        y: 40,
        width: isMobile ? logicalW - 72 : logicalW * 0.5,
        height: logicalH * 0.85,
      });
      setPanOffset({ dx: 0, dy: 0 });
      return;
    }
    const rect = measureLogicalOffsetRect(target, root);
    if (rect.width > 0 && rect.height > 0) {
      setFocusRect(rect);
    } else {
      setFocusRect({
        x: isMobile ? 36 : logicalW * 0.45,
        y: 40,
        width: isMobile ? logicalW - 72 : logicalW * 0.5,
        height: logicalH * 0.85,
      });
    }
    setPanOffset({ dx: 0, dy: 0 });
  }, [focusedSlug, safeCursor, logicalW, logicalH, isMobile]);

  const sceneKey = sceneOverride ?? publication.config.scene;
  const scenePreset = READING_SCENES[sceneKey];

  const pageStep = isMobile ? 1 : 2;
  const currentAnchor = isMobile ? safeCursor : alignedSpreadCursor;
  const canGoNext = currentAnchor + pageStep < totalSheets;
  const canGoPrev = currentAnchor > 0;

  const triggerTurn = useCallback(
    (direction: "next" | "prev") => {
      if (turning || clippingArticle) return;
      const targetCursor =
        direction === "next"
          ? Math.min(totalSheets - 1, currentAnchor + pageStep)
          : Math.max(0, currentAnchor - pageStep);
      if (targetCursor === currentAnchor) return;
      setFocusedSlug(null);
      setTocOpen(false);
      setMagnifierOn(false);
      // モバイル単面は即時軽快に切替、PC見開きは3D Cカーブ紙面めくりを再生
      if (isMobile) {
        setSheetCursor(targetCursor);
      } else {
        setTurning({ direction, targetCursor });
      }
    },
    [turning, clippingArticle, totalSheets, currentAnchor, pageStep, isMobile]
  );

  const handleTurnComplete = useCallback(() => {
    setTurning((current) => {
      if (current) {
        setSheetCursor(current.targetCursor);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    if (
      focusedSlug ||
      clippingArticle ||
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
    clippingArticle,
    backNumbersOpen,
    sheetListOpen,
    searchOpen,
    lightbox,
    triggerTurn,
  ]);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl || !focusedSlug || clippingArticle) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setPanOffset((prev) => ({
        dx: prev.dx - event.deltaX,
        dy: prev.dy - event.deltaY,
      }));
    };
    stageEl.addEventListener("wheel", onWheel, { passive: false });
    return () => stageEl.removeEventListener("wheel", onWheel);
  }, [focusedSlug, clippingArticle]);

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (focusedSlug || clippingArticle) return;
    touchStartXRef.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    if (focusedSlug || clippingArticle) return;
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

  const zoomPercent = ZOOM_STEPS[zoomStepIdx] ?? 130;

  // カメラフィット＆インプレイス拡大幾何計算（既定 130% で前後関係を残した自然な読みやすさ）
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

  const focusScale = isMobile
    ? Math.max(fitScale * (zoomPercent / 100), 1.18 * (zoomPercent / 130))
    : Math.max(fitScale * (zoomPercent / 100), 1.24 * (zoomPercent / 130));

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

  // 大型ルーペの直径（広視野レンズ）＆ 12.5〜16px 相当の最適本文倍率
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
        setSheetCursor(findSheetIndexForSlug(slug));
      } else {
        const located = findEditionAndSheetForSlug(slug);
        if (located.editionId) {
          setSelectedEditionId(located.editionId);
        }
        setSheetCursor(located.sheetIndex);
      }
      setMagnifierOn(false);
      setTocOpen(false);
      setFocusedSlug(slug);
      onSelectArticle?.(slug);
    },
    [sheets, findSheetIndexForSlug, findEditionAndSheetForSlug, onSelectArticle]
  );

  const handleJumpToSheet = useCallback(
    (sheetIdx: number) => {
      const clamped = Math.max(0, Math.min(totalSheets - 1, sheetIdx));
      setFocusedSlug(null);
      setMagnifierOn(false);
      setTocOpen(false);
      setSheetCursor(clamped);
    },
    [totalSheets]
  );

  const handleOpenClipping = useCallback((article: Article) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    setMagnifierOn(false);
    setTocOpen(false);
    setClippingArticle(article);
  }, []);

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
      if (!drag.moved && Math.hypot(dx, dy) > 6) {
        drag.moved = true;
        setIsDragging(true);
        try {
          stageRef.current?.setPointerCapture(event.pointerId);
        } catch {
          // テスト環境・未サポートブラウザでは無視
        }
      }
      if (drag.moved) {
        event.preventDefault();
        setPanOffset({
          dx: drag.baseDx + dx,
          dy: drag.baseDy + dy,
        });
      }
    }
  };

  const handleStagePointerDown = (event: PointerEvent<HTMLElement>) => {
    if (!focusedSlug || clippingArticle) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    if (target?.closest(".baiten-toc-popover, .baiten-clip-trigger, a")) return;
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseDx: panOffset.dx,
      baseDy: panOffset.dy,
      moved: false,
    };
  };

  const handleStagePointerUp = (event: PointerEvent<HTMLElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.moved) {
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 120);
      try {
        if (stageRef.current?.hasPointerCapture(event.pointerId)) {
          stageRef.current.releasePointerCapture(event.pointerId);
        }
      } catch {
        // 無視
      }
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
        const clipBtn = (el as HTMLElement).closest?.(
          "[data-clipping-slug]"
        ) as HTMLElement | null;
        if (clipBtn) {
          const slug = clipBtn.getAttribute("data-clipping-slug");
          const found = findBlockBySlug(sheets, publication.allArticles, slug);
          if (found) {
            handleOpenClipping(found.article);
            return;
          }
        }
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
      } else if (focusedBlock) {
        setClippingArticle(focusedBlock.article);
      }
    }
    setTocOpen(false);
  };

  const spreadContent = (
    <BroadsheetSpreadContent
      activeEdition={activeEdition}
      allSheets={sheets}
      assetBase={assetBase}
      focusedSlug={focusedSlug}
      leftSheet={leftSheet}
      onFigureClick={handleFigureClick}
      onFigureKeyDown={handleFigureKeyDown}
      onJumpToSheet={handleJumpToSheet}
      onOpenClipping={handleOpenClipping}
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

      {/* 単一読書モードのトップバー */}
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
              <button
                className="baiten-glass-btn"
                onClick={() => handleOpenClipping(focusedBlock.article)}
                type="button"
              >
                <Scissors aria-hidden="true" size={14} />
                <span className="baiten-glass-btn__clip-label">
                  切り抜きで全文
                </span>
              </button>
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
                aria-label="目次"
                className="baiten-glass-btn"
                onClick={() => setTocOpen((open) => !open)}
                type="button"
              >
                <List aria-hidden="true" size={15} />
                <span className="baiten-glass-btn__label">目次</span>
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

            {turning || resolvedPreviewTurn !== undefined ? (
              <NewspaperTurn3D
                backSheet={
                  sheets[
                    turning ? turning.targetCursor : alignedSpreadCursor + 2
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

        {/* 大型光学虫眼鏡（12.5〜16px 相当の自然な本文サイズで広視野を滑らせて読む） */}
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

      {/* 下部ナビゲーション：常に「新聞の紙面めくり操作」専用（拡大中でも次の面／前の面へめくれる） */}
      <footer className="baiten-reader-bottombar" dir="ltr">
        <div className="baiten-bottom-pill">
          <button
            aria-label="次の面へ"
            className="baiten-bottom-pill__turn-btn"
            disabled={!canGoNext}
            onClick={() => triggerTurn("next")}
            type="button"
          >
            <ChevronLeft aria-hidden="true" size={16} />
            <span>次の面へ</span>
          </button>

          <span className="baiten-bottom-pill__sep" aria-hidden="true">
            |
          </span>

          <span className="baiten-bottom-pill__label">
            <strong>{publication.config.title}</strong>
            <span>
              {turning || resolvedPreviewTurn !== undefined
                ? (() => {
                    const nextIdx = turning
                      ? turning.targetCursor
                      : alignedSpreadCursor + 2;
                    const tRight = sheets[nextIdx];
                    const tLeft = sheets[nextIdx + 1];
                    const fromLabel = leftSheet
                      ? `${rightSheet?.page ?? 1}–${leftSheet.page}面`
                      : `${rightSheet?.page ?? 1}面`;
                    const toLabel = tLeft
                      ? `${tRight?.page ?? nextIdx + 1}–${tLeft.page}面`
                      : `${tRight?.page ?? nextIdx + 1}面`;
                    return `${fromLabel} → ${toLabel}`;
                  })()
                : pageRangeLabel}
            </span>
          </span>

          <span className="baiten-bottom-pill__sep" aria-hidden="true">
            |
          </span>

          <button
            aria-label="前の面へ"
            className="baiten-bottom-pill__turn-btn"
            disabled={!canGoPrev}
            onClick={() => triggerTurn("prev")}
            type="button"
          >
            <span>前の面へ</span>
            <ChevronRight aria-hidden="true" size={16} />
          </button>
        </div>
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
          setSheetCursor(0);
          setFocusedSlug(null);
          setClippingArticle(null);
          onSelectEdition?.(editionId);
        }}
        open={backNumbersOpen}
        publicationTitle={publication.config.title}
      />

      <SheetListDrawer
        activeSpreadIndex={activeSpreadIndex}
        onClose={() => setSheetListOpen(false)}
        onJumpToSpread={(idx) => {
          setFocusedSlug(null);
          setSheetCursor(isMobile ? idx : idx * 2);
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

      <NewspaperClippingModal
        article={clippingArticle}
        assetBase={assetBase}
        edition={activeEdition}
        onClose={() => setClippingArticle(null)}
        onFigureClick={handleFigureClick}
        onFigureKeyDown={handleFigureKeyDown}
        publication={publication}
      />

      <FigureLightbox onClose={() => setLightbox(null)} payload={lightbox} />
    </section>
  );
}

function BroadsheetSpreadContent({
  publication,
  activeEdition,
  allSheets,
  leftSheet,
  rightSheet,
  focusedSlug,
  assetBase,
  onJumpToSheet,
  onSelectArticle,
  onOpenClipping,
  onFigureClick,
  onFigureKeyDown,
}: {
  readonly publication: ComposedPublication;
  readonly activeEdition: ComposedEdition | null;
  readonly allSheets: readonly ComposedSheet[];
  readonly leftSheet: ComposedSheet | null;
  readonly rightSheet: ComposedSheet | null;
  readonly focusedSlug: string | null;
  readonly assetBase: string;
  readonly onJumpToSheet: (sheetIdx: number) => void;
  readonly onSelectArticle: (slug: string) => void;
  readonly onOpenClipping: (article: Article) => void;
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
              allSheets={allSheets}
              assetBase={assetBase}
              edition={activeEdition}
              focusedSlug={focusedSlug}
              onFigureClick={onFigureClick}
              onFigureKeyDown={onFigureKeyDown}
              onJumpToSheet={onJumpToSheet}
              onOpenClipping={onOpenClipping}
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
              allSheets={allSheets}
              assetBase={assetBase}
              edition={activeEdition}
              focusedSlug={focusedSlug}
              onFigureClick={onFigureClick}
              onFigureKeyDown={onFigureKeyDown}
              onJumpToSheet={onJumpToSheet}
              onOpenClipping={onOpenClipping}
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
  readonly allSheets: readonly ComposedSheet[];
  readonly sheet: ComposedSheet;
  readonly side: "right" | "left";
  readonly focusedSlug: string | null;
  readonly assetBase: string;
  readonly onJumpToSheet: (sheetIdx: number) => void;
  readonly onSelectArticle: (slug: string) => void;
  readonly onOpenClipping: (article: Article) => void;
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
  allSheets,
  sheet,
  side,
  focusedSlug,
  assetBase,
  onJumpToSheet,
  onSelectArticle,
  onOpenClipping,
  onFigureClick,
  onFigureKeyDown,
}: SheetCanvasProps): JSX.Element {
  const { config } = publication;
  const is12Dan = sheet.template === "broadsheet-12dan";
  const isFrontPage =
    sheet.page === 1 &&
    !is12Dan &&
    sheet.template !== "standard-grid" &&
    sheet.template !== "multi-column" &&
    sheet.template !== "block-grid";
  const isSports = config.theme === "sports";
  const leadBlock =
    sheet.blocks.find((b) => b.role === "lead") ?? sheet.blocks[0];
  const columnBox = sheet.blocks.find((b) => b.role === "column-box");
  const otherBlocks = sheet.blocks.filter(
    (b) => b !== leadBlock && b !== columnBox
  );

  if (isFrontPage && leadBlock) {
    const isPhotoOverlay =
      (leadBlock.headlineStyle === "photo-overlay" ||
        (isSports && leadBlock.headlineStyle === undefined)) &&
      Boolean(leadBlock.article.heroImage);
    const allUnits = extractArticleUnits(leadBlock.article);
    const hasTopIntro =
      !isPhotoOverlay &&
      !isSports &&
      config.theme !== "culture" &&
      leadBlock.imageSpan < 3 &&
      allUnits.length >= 2;
    const inlineFigures = selectSheetFigures(leadBlock.article, 1);
    const charBudget = isPhotoOverlay
      ? 420
      : inlineFigures.length > 0 && otherBlocks.length > 0
        ? 440
        : inlineFigures.length > 0
          ? 520
          : 620;
    const { trimmedUnits, truncated } = trimUnitsToBudget(allUnits, charBudget);
    const hasExtraFigures =
      (leadBlock.article.figures?.length ?? 0) > inlineFigures.length;
    const showClippingLink = truncated || hasExtraFigures;

    // 導入段＋写真＋図版＋下部関連記事が揃う面は下段を1段へ集約してはみ出しを防ぐ
    const maxSafeTiers =
      hasTopIntro && (inlineFigures.length > 0 || otherBlocks.length > 0)
        ? 2
        : 3;
    const tierCount = Math.min(
      maxSafeTiers,
      leadBlock.tiers ?? (hasTopIntro ? 2 : 2)
    );
    const splitTiers = splitUnitsIntoTiers(
      trimmedUnits,
      tierCount,
      leadBlock.article.slug
    );
    const topUnits = hasTopIntro ? (splitTiers[0]?.units ?? []) : [];
    const lowerTiers = hasTopIntro ? splitTiers.slice(1) : splitTiers;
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
                    {trimUnitsToBudget(
                      extractArticleUnits(columnBox.article),
                      220
                    ).trimmedUnits.map((unit) => (
                      <p key={unit.key}>{unit.text}</p>
                    ))}
                  </div>
                </button>
              </article>
            ) : null}
          </div>

          {/* 中央〜左側：スポーツ紙写真重ね帯 OR 一般/経済/文化紙トップ組版 */}
          <article
            className={`baiten-lead-story baiten-lead-story--${config.theme} baiten-lead-story--img-${Math.min(3, Math.max(0, leadBlock.imageSpan))}${isPhotoOverlay ? " is-photo-overlay" : ""}${leadBlock.headlineStyle ? ` baiten-headstyle--${leadBlock.headlineStyle}` : ""}${leadBlock.boxStyle && leadBlock.boxStyle !== "none" ? ` baiten-box--${leadBlock.boxStyle}` : ""}${leadBlock.headlineOrientation === "horizontal" ? " is-horizontal-head" : ""}${isFocused ? " is-focused-block" : ""}${isDimmed ? " is-dimmed-block" : ""}`}
            data-article-slug={leadBlock.article.slug}
            data-col-span={leadBlock.colSpan}
            data-headline-style={
              leadBlock.headlineStyle ??
              (isPhotoOverlay ? "photo-overlay" : "solid")
            }
            data-image-span={leadBlock.imageSpan}
            data-role={leadBlock.role}
            data-row-span={leadBlock.rowSpan}
          >
            {isPhotoOverlay && leadBlock.article.heroImage ? (
              <div className="baiten-photo-overlay-lead">
                {/* 写真の上へ縦書き袋文字大見出し・肩赤帯・黒地黄文字帯を豪快に重ねる */}
                <div
                  className={`baiten-photo-overlay-stage baiten-photo-overlay-stage--${leadBlock.overlayPosition ?? "right"} baiten-photo-overlay-stage--${leadBlock.overlayTone ?? "sports-impact"}`}
                >
                  <figure
                    className="baiten-figure baiten-figure--image baiten-photo-overlay__photo"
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
                      height={540}
                      src={`${assetBase}${config.id}/${leadBlock.article.heroImage}`}
                      width={860}
                    />
                  </figure>

                  <button
                    aria-label={leadBlock.article.title}
                    className="baiten-photo-overlay__ribbon"
                    onClick={() => onSelectArticle(leadBlock.article.slug)}
                    type="button"
                  >
                    {(leadBlock.overlayBadge ?? leadBlock.article.kicker) ? (
                      <span className="baiten-photo-overlay__badge">
                        {leadBlock.overlayBadge ?? leadBlock.article.kicker}
                      </span>
                    ) : null}
                    <h2 className="baiten-photo-overlay__headline">
                      {leadBlock.article.title}
                    </h2>
                    {leadBlock.article.subtitle ? (
                      <p className="baiten-photo-overlay__subbar">
                        {leadBlock.article.subtitle}
                      </p>
                    ) : null}
                  </button>

                  {leadBlock.article.heroCaption ? (
                    <div className="baiten-photo-overlay__caption">
                      {leadBlock.article.heroCaption}
                    </div>
                  ) : null}
                </div>

                {/* 写真下の密な多段縦書き本文（はみ出しゼロ） */}
                <div className="baiten-lead-body-area">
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

                  {showClippingLink ? (
                    <ClippingLinkButton
                      article={leadBlock.article}
                      onOpenClipping={onOpenClipping}
                    />
                  ) : null}
                </div>
              </div>
            ) : (
              <>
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

                  {leadBlock.article.heroImage &&
                  leadBlock.imagePlacement !== "none" ? (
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
                          leadBlock.article.heroCaption ??
                          leadBlock.article.title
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

                    {showClippingLink ? (
                      <ClippingLinkButton
                        article={leadBlock.article}
                        onOpenClipping={onOpenClipping}
                      />
                    ) : null}
                  </div>
                </div>
              </>
            )}
          </article>
        </div>

        {otherBlocks.length > 0 ? (
          <div className="baiten-front-subrow">
            {otherBlocks.map((block) => {
              const subFocused = focusedSlug === block.article.slug;
              const subDimmed = Boolean(focusedSlug && !subFocused);
              const rawSubUnits = extractArticleUnits(block.article);
              const { trimmedUnits: subUnits, truncated: subTruncated } =
                trimUnitsToBudget(rawSubUnits, 175);
              return (
                <article
                  className={`baiten-sub-story${block.boxStyle && block.boxStyle !== "none" ? ` baiten-box--${block.boxStyle}` : ""}${subFocused ? " is-focused-block" : ""}${subDimmed ? " is-dimmed-block" : ""}`}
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
                  {subTruncated ? (
                    <ClippingLinkButton
                      article={block.article}
                      compact
                      onOpenClipping={onOpenClipping}
                    />
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  }

  // 2面以降＆12段組・ブロックグリッド面：validateAndPackSheetBlocks 済みの列×段座標を100%忠実配置
  const sheetCols =
    sheet.columns ??
    (is12Dan
      ? 6
      : sheet.template === "block-grid"
        ? 6
        : sheet.template === "multi-column"
          ? 3
          : 2);
  const sheetRows =
    sheet.rows ??
    (is12Dan
      ? 12
      : Math.max(
          2,
          sheet.blocks.reduce(
            (max, b) =>
              Math.max(max, (b.rowStart ? b.rowStart - 1 : 0) + b.rowSpan),
            2
          )
        ));
  const gridStyle = {
    "--sheet-cols": sheetCols,
    "--sheet-rows": sheetRows,
  } as CSSProperties;

  const is12DanFront = is12Dan && sheet.page === 1;
  const indexSheets = allSheets
    .map((s, idx) => ({ sheet: s, idx }))
    .filter((entry) => entry.sheet.page > 1);
  const frontDate = formatJapaneseDate(
    edition?.publishedAt ?? sheet.blocks[0]?.article.publishedAt ?? ""
  );

  return (
    <div
      className={`baiten-sheet ${is12DanFront ? "baiten-sheet--front-12dan" : "baiten-sheet--inner"} baiten-sheet--${side} baiten-sheet--${config.theme} baiten-sheet--tpl-${sheet.template}`}
      data-columns={sheetCols}
      data-rows={sheetRows}
      data-template={sheet.template}
    >
      <div className="baiten-sheet__running-top" dir="ltr">
        {is12DanFront ? (
          <>
            <span className="baiten-sheet__running-title">{config.title}</span>
            <span className="baiten-sheet__running-cat">
              {`${frontDate}　${edition?.label ?? "最新号"}`}
            </span>
            <span className="baiten-sheet__folio">{sheet.page}</span>
          </>
        ) : (
          <>
            <span className="baiten-sheet__folio">{sheet.page}</span>
            <span className="baiten-sheet__running-cat">
              {config.title}　{config.category}
            </span>
            <span className="baiten-sheet__running-title">
              {edition?.label ?? config.title}
            </span>
          </>
        )}
      </div>

      <div
        className={`baiten-inner-grid${is12Dan ? " baiten-inner-grid--12dan" : ""}`}
        style={gridStyle}
      >
        {/* 12段組一面：右上3段にコンパクト題字、その直下3段に「きょうの紙面」面送りインデックス */}
        {is12DanFront ? (
          <>
            <div
              className={`baiten-12dan-masthead baiten-12dan-masthead--${config.theme}`}
              style={{ gridColumn: "1 / span 1", gridRow: "1 / span 3" }}
            >
              <div
                className={`baiten-12dan-masthead__box baiten-masthead-box--${config.theme}`}
              >
                <span className="baiten-12dan-masthead__title">
                  {config.title}
                </span>
                {!isSports ? (
                  <span className="baiten-12dan-masthead__page">
                    {edition?.kind === "extra"
                      ? "号外"
                      : edition?.kind === "special"
                        ? "特集"
                        : "一面"}
                  </span>
                ) : null}
              </div>
              <div className="baiten-12dan-masthead__meta">
                <span>{frontDate}</span>
                <span>{edition?.label ?? "最新号"}</span>
              </div>
            </div>

            <nav
              aria-label="きょうの紙面"
              className="baiten-12dan-index"
              dir="ltr"
              style={{ gridColumn: "1 / span 1", gridRow: "4 / span 3" }}
            >
              <div className="baiten-12dan-index__head">きょうの紙面</div>
              <ul className="baiten-12dan-index__list">
                {indexSheets.slice(0, 4).map(({ sheet: s, idx }) => (
                  <li className="baiten-12dan-index__item" key={s.page}>
                    <button
                      aria-label={`${s.page}面へ移動`}
                      className="baiten-12dan-index__btn"
                      onClick={() => onJumpToSheet(idx)}
                      type="button"
                    >
                      <span className="baiten-12dan-index__page">
                        {s.page}面
                      </span>
                      <span className="baiten-12dan-index__title">
                        {s.blocks[0]?.article.title ?? `${s.page}面記事`}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
          </>
        ) : null}

        {sheet.blocks.map((block) => {
          const colSpan = Math.max(1, Math.min(sheetCols, block.colSpan));
          const rowSpan = Math.max(1, Math.min(sheetRows, block.rowSpan));
          const widthRatio = colSpan / sheetCols;
          const heightRatio = rowSpan / sheetRows;
          const isPhotoOverlay =
            block.headlineStyle === "photo-overlay" &&
            Boolean(block.article.heroImage);
          const isHorizontalColumnBox =
            is12Dan &&
            block.role === "column-box" &&
            colSpan >= 3 &&
            rowSpan <= 3;
          const isHorizontalHead =
            !isPhotoOverlay &&
            !isHorizontalColumnBox &&
            (block.headlineOrientation === "horizontal" ||
              block.headlineStyle === "horizontal-banner");
          const isCompactHead = colSpan <= 1 || rowSpan <= 3;
          const isFocused = focusedSlug === block.article.slug;
          const isDimmed = Boolean(focusedSlug && !isFocused);

          const maxFigures = is12Dan
            ? widthRatio >= 0.45 && heightRatio >= 0.3
              ? 1
              : 0
            : widthRatio >= 0.65 && heightRatio >= 0.45
              ? 2
              : 1;
          const figures = isHorizontalColumnBox
            ? []
            : selectSheetFigures(block.article, maxFigures);
          const hasPhoto =
            !isHorizontalColumnBox &&
            Boolean(block.article.heroImage) &&
            block.imagePlacement !== "none";

          // ブロック面積（モバイル単面 690×950 基準）から 12段組の段数・文字予算を厳密算出し、はみ出しゼロと高密度組版を両立
          const rawUnits = extractArticleUnits(block.article);
          let charBudget: number;
          let desiredTiers: number;

          if (is12Dan) {
            const blockW = colSpan * (690 / sheetCols) - 10;
            const blockH = rowSpan * (950 / sheetRows) - 8;

            if (isHorizontalColumnBox) {
              const availW = Math.max(120, blockW - 44);
              const availH = Math.max(84, blockH - 18);
              const charsPerLine = Math.max(8, Math.floor(availH / 8.5));
              const linesCount = Math.max(8, Math.floor(availW / 12.2));
              desiredTiers = 1;
              charBudget = Math.max(
                180,
                Math.min(620, Math.round(charsPerLine * linesCount * 0.8))
              );
            } else if (isPhotoOverlay) {
              const photoH = Math.min(blockH * 0.54, 280);
              const figH = figures.length > 0 ? 78 : 0;
              const availW = Math.max(100, blockW - 14);
              const availH = Math.max(66, blockH - photoH - figH - 22);
              desiredTiers =
                block.tiers ??
                Math.max(1, Math.min(3, Math.round(availH / 88)));
              const tierH = availH / desiredTiers;
              const charsPerLine = Math.max(5, Math.floor((tierH - 8) / 8.5));
              const linesPerTier = Math.max(4, Math.floor((availW - 8) / 12.0));
              charBudget = Math.max(
                90,
                Math.min(
                  540,
                  Math.round(desiredTiers * charsPerLine * linesPerTier * 0.76)
                )
              );
            } else {
              const headW = isHorizontalHead
                ? 0
                : block.role === "lead" || colSpan >= 3
                  ? 54
                  : colSpan === 2
                    ? 42
                    : 30;
              const headH = isHorizontalHead
                ? block.article.subtitle
                  ? 44
                  : 30
                : 0;
              const photoH = hasPhoto
                ? Math.min(
                    (blockH - headH) * 0.42,
                    block.imageSpan >= 2 ? 170 : 124
                  )
                : 0;
              const figH = figures.length > 0 ? 84 : 0;
              const availW = Math.max(62, blockW - headW - 14);
              const availH = Math.max(62, blockH - headH - photoH - figH - 22);
              desiredTiers =
                block.tiers ??
                Math.max(1, Math.min(4, Math.round(availH / 94)));
              const tierH = availH / desiredTiers;
              const charsPerLine = Math.max(5, Math.floor((tierH - 8) / 8.5));
              const linesPerTier = Math.max(3, Math.floor((availW - 8) / 12.0));
              charBudget = Math.max(
                70,
                Math.min(
                  780,
                  Math.round(desiredTiers * charsPerLine * linesPerTier * 0.76)
                )
              );
            }
          } else {
            const areaBudget = Math.round(
              widthRatio * heightRatio * 1450 -
                (hasPhoto ? 190 : 0) -
                figures.length * 140
            );
            charBudget = Math.max(95, Math.min(820, areaBudget));
            desiredTiers =
              block.tiers ?? (heightRatio >= 0.5 && !hasPhoto ? 2 : 1);
          }

          const { trimmedUnits, truncated } = trimUnitsToBudget(
            rawUnits,
            charBudget
          );
          const hasExtraFigures =
            (block.article.figures?.length ?? 0) > figures.length;
          const showClippingLink = truncated || hasExtraFigures;

          const tiers = splitUnitsIntoTiers(
            trimmedUnits,
            desiredTiers,
            block.article.slug
          );

          const cellStyle: CSSProperties = {
            gridColumn:
              block.colStart !== undefined
                ? `${block.colStart} / span ${colSpan}`
                : `span ${colSpan}`,
            gridRow:
              block.rowStart !== undefined
                ? `${block.rowStart} / span ${rowSpan}`
                : `span ${rowSpan}`,
          };

          if (isHorizontalColumnBox) {
            return (
              <article
                className={`baiten-inner-block baiten-12dan-bottom-column baiten-inner-block--${block.role}${isFocused ? " is-focused-block" : ""}${isDimmed ? " is-dimmed-block" : ""}`}
                data-article-slug={block.article.slug}
                data-box-style="double-frame"
                data-col-span={colSpan}
                data-col-start={block.colStart}
                data-role={block.role}
                data-row-span={rowSpan}
                data-row-start={block.rowStart}
                key={block.article.slug}
                style={cellStyle}
              >
                <button
                  aria-label={block.article.title}
                  className="baiten-12dan-bottom-column__head"
                  onClick={() => onSelectArticle(block.article.slug)}
                  type="button"
                >
                  <span className="baiten-12dan-bottom-column__title">
                    {block.article.title}
                  </span>
                </button>
                <div className="baiten-12dan-bottom-column__content">
                  <button
                    className="baiten-12dan-bottom-column__body"
                    onClick={() => onSelectArticle(block.article.slug)}
                    title={`${block.article.title}を拡大して読む`}
                    type="button"
                  >
                    <TierContent units={trimmedUnits} />
                  </button>
                  {showClippingLink ? (
                    <ClippingLinkButton
                      article={block.article}
                      compact
                      onOpenClipping={onOpenClipping}
                    />
                  ) : null}
                </div>
              </article>
            );
          }

          return (
            <article
              className={`baiten-inner-block baiten-inner-block--${block.role}${widthRatio >= 0.48 ? " is-wide" : ""}${heightRatio >= 0.48 ? " is-tall" : ""}${isCompactHead ? " is-compact-head" : ""}${isHorizontalHead ? " is-horizontal-head" : ""}${isPhotoOverlay ? " is-photo-overlay" : ""}${block.headlineStyle ? ` baiten-headstyle--${block.headlineStyle}` : ""}${block.boxStyle && block.boxStyle !== "none" ? ` baiten-box--${block.boxStyle}` : ""}${isFocused ? " is-focused-block" : ""}${isDimmed ? " is-dimmed-block" : ""}`}
              data-article-slug={block.article.slug}
              data-box-style={block.boxStyle ?? "none"}
              data-col-span={colSpan}
              data-col-start={block.colStart}
              data-headline-style={block.headlineStyle ?? "plain"}
              data-image-span={block.imageSpan}
              data-role={block.role}
              data-row-span={rowSpan}
              data-row-start={block.rowStart}
              key={block.article.slug}
              style={cellStyle}
            >
              {isPhotoOverlay && block.article.heroImage ? (
                <div className="baiten-inner-overlay-wrap">
                  {isSports &&
                  colSpan >= 3 &&
                  rowSpan >= 5 &&
                  (block.overlayBadge || block.article.kicker) ? (
                    <button
                      aria-label={block.article.title}
                      className="baiten-sports-tbar"
                      onClick={() => onSelectArticle(block.article.slug)}
                      type="button"
                    >
                      <span className="baiten-sports-tbar__badge">
                        {block.overlayBadge ?? block.article.kicker}
                      </span>
                      {block.article.subtitle ? (
                        <span className="baiten-sports-tbar__text">
                          {block.article.subtitle}
                        </span>
                      ) : null}
                    </button>
                  ) : null}
                  <div
                    className={`baiten-photo-overlay-stage${rowSpan >= 6 ? "" : " baiten-photo-overlay-stage--compact"} baiten-photo-overlay-stage--${block.overlayPosition ?? "right"} baiten-photo-overlay-stage--${block.overlayTone ?? "sports-impact"}`}
                  >
                    <figure
                      className="baiten-figure baiten-figure--image baiten-photo-overlay__photo"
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
                        width={680}
                      />
                    </figure>
                    <button
                      aria-label={block.article.title}
                      className="baiten-photo-overlay__ribbon"
                      onClick={() => onSelectArticle(block.article.slug)}
                      type="button"
                    >
                      {(!isSports || colSpan < 3 || rowSpan < 5) &&
                      (block.overlayBadge ?? block.article.kicker) ? (
                        <span className="baiten-photo-overlay__badge">
                          {block.overlayBadge ?? block.article.kicker}
                        </span>
                      ) : null}
                      <h2 className="baiten-photo-overlay__headline">
                        {block.article.title}
                      </h2>
                      {block.article.subtitle ? (
                        <p className="baiten-photo-overlay__subbar">
                          {block.article.subtitle}
                        </p>
                      ) : null}
                    </button>
                    {block.article.heroCaption ? (
                      <div className="baiten-photo-overlay__caption">
                        {block.article.heroCaption}
                      </div>
                    ) : null}
                  </div>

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

                  {showClippingLink ? (
                    <ClippingLinkButton
                      article={block.article}
                      compact
                      onOpenClipping={onOpenClipping}
                    />
                  ) : null}
                </div>
              ) : (
                <>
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

                  <div className="baiten-inner-block__content">
                    {hasPhoto && block.article.heroImage ? (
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

                    {showClippingLink ? (
                      <ClippingLinkButton
                        article={block.article}
                        compact
                        onOpenClipping={onOpenClipping}
                      />
                    ) : null}
                  </div>
                </>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}

function ClippingLinkButton({
  article,
  compact = false,
  onOpenClipping,
}: {
  readonly article: Article;
  readonly compact?: boolean;
  readonly onOpenClipping: (article: Article) => void;
}): JSX.Element {
  return (
    <div
      className={`baiten-clip-trigger-row${compact ? " is-compact" : ""}`}
      dir="ltr"
    >
      <button
        aria-label={`${article.title}の全文を新聞切り抜きで読む`}
        className="baiten-clip-trigger"
        data-clipping-slug={article.slug}
        onClick={(event) => {
          event.stopPropagation();
          onOpenClipping(article);
        }}
        type="button"
      >
        <Scissors aria-hidden="true" size={10} />
        <span>{compact ? "切り抜きで全文" : "続きを切り抜きで読む"}</span>
      </button>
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
  const filtered = all.filter(
    (fig) => !(fig.kind === "image" && fig.src && fig.src === article.heroImage)
  );
  return filtered.slice(0, maxCount);
}

function trimUnitsToBudget(
  units: readonly ParagraphUnit[],
  maxChars: number
): {
  readonly trimmedUnits: ParagraphUnit[];
  readonly truncated: boolean;
} {
  const out: ParagraphUnit[] = [];
  let used = 0;
  let truncated = false;

  for (let i = 0; i < units.length; i++) {
    const unit = units[i];
    if (!unit) continue;
    const len = unit.text.length;
    if (used + len <= maxChars) {
      out.push(unit);
      used += len;
      continue;
    }

    // 残り予算で自然な句点位置まで切り詰める（見出しが末尾に孤立しないよう除外）
    const remaining = maxChars - used;
    if (unit.kind === "paragraph" && remaining >= 32) {
      const slice = unit.text.slice(0, remaining);
      const lastPeriod = Math.max(
        slice.lastIndexOf("。"),
        slice.lastIndexOf("、")
      );
      const cut =
        lastPeriod >= 24 ? slice.slice(0, lastPeriod + 1) : `${slice}…`;
      out.push({ ...unit, text: cut.endsWith("…") ? cut : `${cut}…` });
    }
    truncated = true;
    break;
  }

  // 末尾が見出しだけで終わった場合は取り除く
  while (out.length > 0 && out[out.length - 1]?.kind === "heading") {
    out.pop();
    truncated = true;
  }

  if (out.length === 0 && units[0]) {
    const first = units[0];
    const cut =
      first.text.length > maxChars
        ? `${first.text.slice(0, Math.max(20, maxChars - 1))}…`
        : first.text;
    out.push({ ...first, text: cut });
    truncated = first.text.length > maxChars || units.length > 1;
  }

  return { trimmedUnits: out, truncated };
}

function extractArticleUnits(article: Article): ParagraphUnit[] {
  const units: ParagraphUnit[] = [];
  const raw = article.body.replace(/\r\n/g, "\n");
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
